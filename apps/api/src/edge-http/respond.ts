import { bearerOf } from "@nabom/application";
import {
  CONTRACT_HEADER,
  CONTRACT_VERSION,
  ClientUnsupported,
  type FailureCode,
  type FailureParts,
  failureOf,
  isKnownFailure,
  MIN_CLIENT_CONTRACT,
} from "@nabom/contract";
import { StoreUnavailable } from "@nabom/kernel";
import { Cause, Effect } from "effect";
import { type HttpServerRequest, HttpServerResponse } from "effect/http";
import { HTTP_STATUS } from "./status.ts";

export const JSON_TYPE = "application/json";

/** The id of the request in the answer's headers, the same as `meta.requestId`, so the Worker's log line can say which answer it was. */
export const REQUEST_ID_ANSWER = "x-request-id";

/** `Nabom-Contract` older than the oldest version the server reads: the app is out of date (ADR 0003 decision 18). */
export const checkClient = (request: HttpServerRequest.HttpServerRequest) => {
  const sent = request.headers[CONTRACT_HEADER.toLowerCase()];
  if (sent === undefined) return Effect.void;
  const version = Number(sent);
  if (Number.isInteger(version) && version > CONTRACT_VERSION)
    // an app newer than this server: the server was rolled back (or the app is ahead of a deploy that is on its way). The
    // app's writes are not refused for good: it waits and sends them again when a server that reads them is there
    return Effect.fail(
      new StoreUnavailable({
        message: `this server speaks contract ${String(CONTRACT_VERSION)} and the app speaks ${sent}: try again in a moment`,
      }),
    );
  return Number.isInteger(version) && version >= MIN_CLIENT_CONTRACT
    ? Effect.void
    : Effect.fail(
        new ClientUnsupported({ message: `this server no longer reads contract ${sent}` }),
      );
};

/**
 * What the edge logs of a failure it answers: a defect, and the failures of the service's own store, whose words (SQL, the
 * driver's) are not the person's and are not in the answer. `StoreFailed` is an error (it is told to PostHog with its stack),
 * `StoreUnavailable` (a busy journal) a warning. A failure a person causes (a refusal, a missing login) is not logged.
 */
export const logFailure = (label: string, cause: Cause.Cause<unknown>): Effect.Effect<void> => {
  const failure = Cause.squash(cause);
  if (!isKnownFailure(failure) || failure._tag === "StoreFailed")
    return Effect.logError(label, cause);
  if (failure._tag === "StoreUnavailable") return Effect.logWarning(label, cause);
  return Effect.void;
};

export const respond = (
  status: number,
  body: unknown,
  query: boolean,
  extra?: Readonly<Record<string, string>>,
) =>
  HttpServerResponse.jsonUnsafe(body, {
    status,
    headers: {
      "cache-control": "no-store",
      ...(query ? { "accept-query": JSON_TYPE } : {}),
      ...extra,
    },
  });

/** Only a refusal that says "again in a moment" carries a `Retry-After`; `FEEDBACK_COUNT_TOO_LARGE` is a 429 that does not. */
const retryAfterOf = (code: FailureCode): Readonly<Record<string, string>> | undefined => {
  if (code === "STORE_UNAVAILABLE") return { "retry-after": "1" };
  if (code === "FEEDBACK_UNAVAILABLE") return { "retry-after": "60" };
  return undefined;
};

/**
 * The envelope of a failure. A browser's login that ended takes what the browser cached of the person with it: the photos
 * are kept for a year and would open after the login is gone. `"cache"` only: `"storage"` would throw away what is not
 * uploaded yet. A request that carried a token is not a browser's login, and one with no login (`AUTH_REQUIRED`) had
 * nothing to end.
 */
export const failureResponse = (
  parts: FailureParts,
  request: HttpServerRequest.HttpServerRequest,
  requestId: string,
  query: boolean,
) =>
  respond(HTTP_STATUS[parts.code], failureOf(parts, requestId), query, {
    ...retryAfterOf(parts.code),
    ...(parts.code === "AUTH_EXPIRED" && bearerOf(new Headers(request.headers)) === undefined
      ? { "clear-site-data": '"cache"' }
      : {}),
    [REQUEST_ID_ANSWER]: requestId,
  });
