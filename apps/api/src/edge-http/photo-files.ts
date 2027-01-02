import { admit, Authenticator, PhotoFiles, type PhotoVariant } from "@nabom/application";
import {
  failureParts,
  isKnownFailure,
  MediaUnsupported,
  PhotoTooLarge,
  successOf,
} from "@nabom/contract";
import { PhotoId } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { Cause, Effect, Result, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { checkClient, failureResponse, logFailure, respond } from "./respond.ts";

/** Two files of a photo, the form's fields and the boundaries: far over what the two limits add up to, so a flood is stopped at the door. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const decodeId = Schema.decodeUnknownResult(PhotoId);

const idOf = (value: unknown, field: string) =>
  Effect.fromResult(
    Result.mapError(
      decodeId(value),
      () => new InputInvalid({ message: "the photo id is pho_ and a UUIDv7", field }),
    ),
  );

const fileOf = (form: FormData, name: string) =>
  Effect.gen(function* () {
    const part = form.get(name);
    if (typeof part === "string" || part === null)
      return yield* new InputInvalid({ message: `${name} is a file`, field: `/${name}` });
    return new Uint8Array(
      yield* Effect.tryPromise({
        try: () => part.arrayBuffer(),
        catch: () => new InputInvalid({ message: `${name} could not be read`, field: `/${name}` }),
      }),
    );
  });

const textOf = (form: FormData, name: string): string | undefined => {
  const part = form.get(name);
  return typeof part === "string" ? part : undefined;
};

/**
 * A request of these routes under an id of its own. Its failures end as the envelope every other route answers with;
 * anything else is `INTERNAL`.
 */
const enveloped = <E, R>(
  request: HttpServerRequest.HttpServerRequest,
  program: (requestId: string) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>,
) =>
  Effect.gen(function* () {
    const requestId = `req_${yield* (yield* SecureRandom.SecureRandom).uuidV4()}`;
    return yield* program(requestId).pipe(
      // failure-policy: the HTTP edge is where every failure becomes an envelope: a known failure by its code, a defect as INTERNAL
      Effect.catchCause((cause) => {
        const failure = Cause.squash(cause);
        const parts = isKnownFailure(failure)
          ? failureParts(failure)
          : { code: "INTERNAL" as const, message: "the service failed; the cause is in its logs" };
        return logFailure("photo route failed", cause).pipe(
          Effect.as(failureResponse(parts, request, requestId, false)),
        );
      }),
    );
  });

/** `POST /v1/photos`: the two JPEGs a device made, as multipart (`id`, `image`, `thumbnail`, and their SHA-256 when it has them). */
const upload = (request: HttpServerRequest.HttpServerRequest) =>
  enveloped(request, (requestId) =>
    Effect.gen(function* () {
      yield* checkClient(request);
      // the same door every operation goes through: a token that only reads puts no file on the server
      const who = yield* admit(
        { effect: "write", audience: ["member"] },
        yield* (yield* Authenticator).authenticate(new Headers(request.headers)),
      );
      const type = request.headers["content-type"] ?? "";
      if (!type.toLowerCase().startsWith("multipart/form-data"))
        return yield* new MediaUnsupported({
          message: "a photo is sent as multipart/form-data",
          expected: ["multipart/form-data"],
        });
      const sent = Number(request.headers["content-length"] ?? "0");
      if (sent > MAX_BODY_BYTES)
        return yield* new PhotoTooLarge({ message: "the request is larger than a photo may be" });
      const bytes = yield* request.arrayBuffer.pipe(
        Effect.mapError(() => new InputInvalid({ message: "the request body could not be read" })),
      );
      if (bytes.byteLength > MAX_BODY_BYTES)
        return yield* new PhotoTooLarge({ message: "the request is larger than a photo may be" });
      const form = yield* Effect.tryPromise({
        try: () => new Response(bytes, { headers: { "content-type": type } }).formData(),
        catch: () => new InputInvalid({ message: "the body is not multipart/form-data" }),
      });
      const id = yield* idOf(textOf(form, "id"), "/id");
      const image = yield* fileOf(form, "image");
      const thumbnail = yield* fileOf(form, "thumbnail");
      const imageSha256 = textOf(form, "imageSha256");
      const thumbnailSha256 = textOf(form, "thumbnailSha256");
      yield* (yield* PhotoFiles).upload(who.id, {
        id,
        image,
        thumbnail,
        ...(imageSha256 === undefined ? {} : { imageSha256 }),
        ...(thumbnailSha256 === undefined ? {} : { thumbnailSha256 }),
      });
      return respond(200, successOf({ id }, requestId, {}), false);
    }),
  );

/** `GET /v1/photos/{id}/image` and `/thumbnail`: the file to its owner only; no login or another person's photo is an envelope, never bytes. */
const open = (variant: PhotoVariant) => (request: HttpServerRequest.HttpServerRequest) =>
  enveloped(request, () =>
    Effect.gen(function* () {
      const who = yield* admit(
        { effect: "read", audience: ["member"] },
        yield* (yield* Authenticator).authenticate(new Headers(request.headers)),
      );
      const params = yield* HttpRouter.params;
      const id = yield* idOf(params["id"], "/id");
      const file = yield* (yield* PhotoFiles).open(who.id, id, variant);
      return HttpServerResponse.raw(file.body, {
        status: 200,
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(file.size),
          "cache-control": "private, immutable, max-age=31536000",
          vary: "Cookie",
          "x-content-type-options": "nosniff",
        },
      });
    }),
  );

/** The routes that carry a file, not JSON: they cannot be operations of a port, so they are here, once (ADR 0010). */
export const photoRoutes = [
  HttpRouter.route("POST", "/v1/photos", upload),
  HttpRouter.route("GET", "/v1/photos/:id/image", open("image")),
  HttpRouter.route("GET", "/v1/photos/:id/thumbnail", open("thumbnail")),
] as const;
