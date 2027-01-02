import {
  admit,
  Authenticator,
  type BundleFiles,
  type JournalReader,
  type PhotoFiles,
} from "@nabom/application";
import {
  type HttpRoute,
  failureParts,
  isKnownFailure,
  MediaUnsupported,
  RouteNotFound,
  routesOf as routesOfOperation,
  successOf,
} from "@nabom/contract";
import { type AppOperation, type Call, IdempotencyKey, InputInvalid } from "@nabom/kernel";
import { Cause, Effect, Layer, Result, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter, HttpServer, HttpServerRequest } from "effect/http";
import { bundleRoutes } from "./bundle-files.ts";
import { mcpRoutes } from "./mcp/index.ts";
import type { PromiseBridge } from "./promise-bridge.ts";
import { photoRoutes } from "./photo-files.ts";
import { runOperation } from "./run.ts";
import {
  checkClient,
  failureResponse,
  JSON_TYPE,
  logFailure,
  REQUEST_ID_ANSWER,
  respond,
} from "./respond.ts";

/** The caller of an operation whose `audience` is anyone: nobody in particular. */
const ANONYMOUS: Call["principal"] = { id: "anonymous" };

const decodeKey = Schema.decodeUnknownResult(IdempotencyKey);

/** The key of a write, from `Idempotency-Key`; a read has none. A write without a good one is refused. */
const keyOf = (request: HttpServerRequest.HttpServerRequest, needed: boolean) =>
  Effect.gen(function* () {
    const sent = request.headers["idempotency-key"];
    if (sent === undefined)
      return needed
        ? yield* new InputInvalid({
            message: "a write carries an Idempotency-Key",
            field: "Idempotency-Key",
            hint: "make a UUIDv7 for each command and send the same one when you retry",
          })
        : undefined;
    const key = decodeKey(sent);
    if (Result.isFailure(key))
      return yield* new InputInvalid({
        message: "the Idempotency-Key is not a UUIDv7 in its lowercase 36-character form",
        field: "Idempotency-Key",
      });
    return key.success;
  });

const parseJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown));

/** The JSON body of a `QUERY`; none is `{}`. A body that is not `application/json` is 415 (RFC 10008). */
const readBody = (request: HttpServerRequest.HttpServerRequest, method: string) =>
  Effect.gen(function* () {
    const text = yield* request.text.pipe(
      Effect.mapError(() => new InputInvalid({ message: "the request body could not be read" })),
    );
    if (text.trim() === "") return {};
    if (!(request.headers["content-type"] ?? "").toLowerCase().startsWith(JSON_TYPE))
      return yield* new MediaUnsupported({
        message: `the body of a ${method} is application/json`,
        expected: [JSON_TYPE],
      });
    const parsed = parseJson(text);
    if (Result.isFailure(parsed))
      return yield* new InputInvalid({ message: "the body is not JSON" });
    return parsed.success;
  });

/** `limit` and `cursor` are URL parameters, never body members. A `limit` that is not digits stays text: the schema refuses it. */
const urlInput = (url: URL) => {
  const limit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  return {
    ...(limit === null ? {} : { limit: /^\d+$/.test(limit) ? Number(limit) : limit }),
    ...(cursor === null ? {} : { cursor }),
  };
};

/** A token travels in the `Authorization` header only: one in the address would be kept in logs and histories. */
const refuseTokenInUrl = (url: URL) =>
  ["token", "access_token", "api_key"].some((name) => url.searchParams.has(name))
    ? Effect.fail(
        new InputInvalid({
          message: "a token is sent in the Authorization header, never in the address",
          field: "token",
        }),
      )
    : Effect.void;

/** Who an operation runs as: nobody for `anyone`, else the person the login names; an operation of operators is theirs only. */
const principalOf = <R>(operation: AppOperation<R>, request: HttpServerRequest.HttpServerRequest) =>
  Effect.gen(function* () {
    if (operation.spec.audience.includes("anyone")) return ANONYMOUS;
    const authenticator = yield* Authenticator;
    const who = yield* authenticator.authenticate(new Headers(request.headers));
    return yield* admit(operation.spec, who);
  });

const handler =
  <R>(operation: AppOperation<R>, route: HttpRoute) =>
  (request: HttpServerRequest.HttpServerRequest) =>
    Effect.gen(function* () {
      const requestId = `req_${yield* (yield* SecureRandom.SecureRandom).uuidV4()}`;
      const query = route.method === "QUERY";
      const hasBody = route.method !== "GET";
      const program = Effect.gen(function* () {
        const url = new URL(request.url, "http://worker.invalid");
        const params = yield* HttpRouter.params;
        yield* checkClient(request);
        yield* refuseTokenInUrl(url);
        const principal = yield* principalOf(operation, request);
        const body = hasBody ? yield* readBody(request, route.method) : {};
        if (typeof body !== "object" || body === null || Array.isArray(body))
          return yield* new InputInvalid({ message: "the body is a JSON object" });
        const paging = urlInput(url);
        if (query && ("limit" in body || "cursor" in body))
          return yield* new InputInvalid({
            message: "limit and cursor are URL parameters, not body members",
            field: "limit" in body ? "/limit" : "/cursor",
          });
        const input = { ...body, ...paging, ...params };
        const key = yield* keyOf(request, operation.spec.key === "required");
        const call: Call = {
          principal,
          requestId,
          ...(key === undefined ? {} : { idempotencyKey: key }),
        };
        const { data, acked } = yield* runOperation(operation, call, input);
        return respond(200, successOf(data, requestId, acked), query, {
          [REQUEST_ID_ANSWER]: requestId,
        });
      });
      return yield* program.pipe(
        // failure-policy: the HTTP edge is where every failure becomes an envelope: a known failure by its code, a defect as INTERNAL
        Effect.catchCause((cause) => {
          const failure = Cause.squash(cause);
          const parts = isKnownFailure(failure)
            ? failureParts(failure)
            : {
                code: "INTERNAL" as const,
                message: "the service failed; the cause is in its logs",
              };
          return logFailure("operation failed", cause).pipe(
            Effect.as(failureResponse(parts, request, requestId, query)),
          );
        }),
        // every line the operation logs, a defect's too, says which request it was in
        Effect.annotateLogs({
          request_id: requestId,
          operation: operation.name,
          ...(request.headers["x-request-id"] === undefined
            ? {}
            : { client_request_id: request.headers["x-request-id"] }),
        }),
      );
    });

const notFound = (request: HttpServerRequest.HttpServerRequest) =>
  Effect.gen(function* () {
    const requestId = `req_${yield* (yield* SecureRandom.SecureRandom).uuidV4()}`;
    const failure = new RouteNotFound({
      message: `no route ${request.method} ${request.url.split("?")[0] ?? ""}`,
    });
    return failureResponse(failureParts(failure), request, requestId, false);
  });

/** `/v1/trial-items/{id}` is `/v1/trial-items/:id` to the router. */
const patternOf = (path: string): `/${string}` =>
  `/${path.slice(1).replaceAll(/\{(\w+)\}/g, ":$1")}`;

/**
 * Every route of every operation of the app, folded from the specs, and a last route that answers anything else with
 * the failure envelope of `ROUTE_NOT_FOUND`. A route is added by declaring an operation, never here.
 */
const httpRoutes = <R>(operations: ReadonlyArray<AppOperation<R>>) =>
  HttpRouter.addAll([
    ...operations
      .filter((operation) => operation.spec.surfaces.includes("http"))
      .flatMap((operation) =>
        routesOfOperation(operation).map((route) =>
          HttpRouter.route(route.method, patternOf(route.path), handler(operation, route)),
        ),
      ),
    ...photoRoutes,
    ...bundleRoutes,
    ...mcpRoutes(operations),
    HttpRouter.route("*", "/*", notFound),
  ]);

/**
 * `Request` in, `Response` out: the routes of `operations`, served with `services` (what the plugins' ports are
 * implemented by, and the journal the edge reads the head of a person's read from), as a web handler the Worker's `fetch`
 * and an in-process test both call.
 */
export const webHandlerOf = <R, E>(
  operations: ReadonlyArray<AppOperation<R | Authenticator>>,
  services: Layer.Layer<
    | R
    | Authenticator
    | PhotoFiles
    | BundleFiles
    | PromiseBridge
    | JournalReader
    | SecureRandom.SecureRandom,
    E
  >,
) =>
  HttpRouter.toWebHandler(
    httpRoutes(operations).pipe(
      HttpRouter.provideRequest(services),
      Layer.provide(HttpServer.layerServices),
    ),
  );
