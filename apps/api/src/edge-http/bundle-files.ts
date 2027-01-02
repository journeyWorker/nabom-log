import { admit, Authenticator, BundleFiles, PREVIEW_MAX_BYTES } from "@nabom/application";
import {
  ExportId,
  failureParts,
  ImportId,
  ImportTooLarge,
  isKnownFailure,
  MediaUnsupported,
  successOf,
} from "@nabom/contract";
import { InputInvalid } from "@nabom/kernel";
import { Cause, Effect, Result, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { checkClient, failureResponse, logFailure, respond } from "./respond.ts";

const decodeImportId = Schema.decodeUnknownResult(ImportId);
const decodeExportId = Schema.decodeUnknownResult(ExportId);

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
        return logFailure("bundle route failed", cause).pipe(
          Effect.as(failureResponse(parts, request, requestId, false)),
        );
      }),
    );
  });

/**
 * `POST /v1/imports?id=imp_…`: the bundle the person chose, as the body (JSON). The answer is its preview; nothing of the
 * person's records changes. The body is the file as it is: the server reads it once.
 */
const preview = (request: HttpServerRequest.HttpServerRequest) =>
  enveloped(request, (requestId) =>
    Effect.gen(function* () {
      yield* checkClient(request);
      // a preview makes a job and keeps the file: a token that only reads does neither
      const who = yield* admit(
        { effect: "write", audience: ["member"] },
        yield* (yield* Authenticator).authenticate(new Headers(request.headers)),
      );
      if (!(request.headers["content-type"] ?? "").toLowerCase().startsWith("application/json"))
        return yield* new MediaUnsupported({
          message: "a bundle is sent as application/json",
          expected: ["application/json"],
        });
      const id = new URL(request.url, "http://worker.invalid").searchParams.get("id");
      const parsed = decodeImportId(id);
      if (Result.isFailure(parsed))
        return yield* new InputInvalid({
          message: "the id of the file is imp_ and a UUIDv7, in the query",
          field: "/id",
        });
      const declared = Number(request.headers["content-length"]);
      if (declared > PREVIEW_MAX_BYTES)
        return yield* new ImportTooLarge({ message: "the file is larger than a preview can read" });
      const text = yield* request.text.pipe(
        Effect.mapError(() => new InputInvalid({ message: "the request body could not be read" })),
      );
      const view = yield* (yield* BundleFiles).preview(who.id, parsed.success, text);
      return respond(200, successOf(view, requestId, {}), false);
    }),
  );

const download =
  (file: "bundle" | "calendar" | "someday", name: string, type: string) =>
  (request: HttpServerRequest.HttpServerRequest) =>
    enveloped(request, () =>
      Effect.gen(function* () {
        const who = yield* admit(
          { effect: "read", audience: ["member"] },
          yield* (yield* Authenticator).authenticate(new Headers(request.headers)),
        );
        const params = yield* HttpRouter.params;
        const parsed = decodeExportId(params["id"]);
        if (Result.isFailure(parsed))
          return yield* new InputInvalid({
            message: "the id of the export is exp_ and a UUIDv7",
            field: "/id",
          });
        const files = yield* BundleFiles;
        const body =
          file === "bundle"
            ? yield* files.bundle(who.id, parsed.success)
            : yield* files.calendar(who.id, parsed.success, file);
        return HttpServerResponse.raw(body.body, {
          status: 200,
          headers: {
            "content-type": type,
            "content-disposition": `attachment; filename="${name}"`,
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        });
      }),
    );

/** The routes of the data plugin that carry a file, not JSON: the bundle and the calendar files out, a chosen file in. */
export const bundleRoutes = [
  HttpRouter.route("POST", "/v1/imports", preview),
  HttpRouter.route(
    "GET",
    "/v1/exports/:id/bundle",
    download("bundle", "nabom-log-export.json", "application/json; charset=utf-8"),
  ),
  HttpRouter.route(
    "GET",
    "/v1/exports/:id/calendar",
    download("calendar", "nabom-log.ics", "text/calendar; charset=utf-8"),
  ),
  HttpRouter.route(
    "GET",
    "/v1/exports/:id/someday",
    download("someday", "nabom-log-someday.ics", "text/calendar; charset=utf-8"),
  ),
] as const;
