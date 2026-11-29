import {
  CONTRACT_HEADER,
  ClientUnsupported,
  type FailureCode,
  type FailureParts,
  failureOf,
  MIN_CLIENT_CONTRACT,
} from "@nabom/contract";
import { Effect } from "effect";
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
  return Number.isInteger(version) && version >= MIN_CLIENT_CONTRACT
    ? Effect.void
    : Effect.fail(
        new ClientUnsupported({ message: `this server no longer reads contract ${sent}` }),
      );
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

export const failureResponse = (parts: FailureParts, requestId: string, query: boolean) =>
  respond(HTTP_STATUS[parts.code], failureOf(parts, requestId), query, {
    ...retryAfterOf(parts.code),
    [REQUEST_ID_ANSWER]: requestId,
  });
