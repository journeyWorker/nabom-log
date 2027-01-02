/**
 * The answers of the contract: `{ ok, data, meta }` and `{ ok: false, error, meta }` made by the contract's own
 * `successOf` and `failureOf`, so the hint and `retryable` of a code are the registry's. The status of a code is the
 * edge's (`apps/api/src/edge-http/status.ts`); the record is typed by `FailureCode`, so a code added to the contract
 * and missing here does not compile.
 */
import { failureOf, successOf, type FailureCode, type FailureParts } from "@nabom/contract";
import { HttpResponse } from "msw";

const STATUS: Readonly<Record<FailureCode, number>> = {
  INPUT_INVALID: 400,
  OPERATION_REUSED: 409,
  OPERATION_EXPIRED: 409,
  QUERY_INVALID: 422,
  ROUTE_NOT_FOUND: 404,
  MEDIA_UNSUPPORTED: 415,
  STORE_UNAVAILABLE: 503,
  STORE_FAILED: 500,
  AUTH_REQUIRED: 401,
  AUTH_EXPIRED: 401,
  MEMBER_DENIED: 403,
  ACCESS_DENIED: 403,
  INVITE_NOT_FOUND: 404,
  INVITE_CONFLICT: 409,
  PLAN_ITEM_NOT_FOUND: 404,
  PLAN_ITEM_CONFLICT: 409,
  PLAN_SERIES_NOT_FOUND: 404,
  PLAN_SERIES_CONFLICT: 409,
  ROUTINE_NOT_FOUND: 404,
  ROUTINE_CONFLICT: 409,
  REST_PERIOD_NOT_FOUND: 404,
  REST_PERIOD_CONFLICT: 409,
  STICKER_NOT_FOUND: 404,
  STICKER_CONFLICT: 409,
  EMOTION_NOT_FOUND: 404,
  EMOTION_CONFLICT: 409,
  PHOTO_NOT_FOUND: 404,
  PHOTO_CONFLICT: 409,
  PHOTO_INVALID: 422,
  PHOTO_TOO_LARGE: 413,
  CLIENT_UNSUPPORTED: 422,
  EXPORT_NOT_FOUND: 404,
  FEEDBACK_COUNT_TOO_LARGE: 429,
  FEEDBACK_UNAVAILABLE: 503,
  TOKEN_NOT_FOUND: 404,
  TOKEN_CONFLICT: 409,
  LOGIN_NOT_FOUND: 404,
  LOGIN_CONFLICT: 409,
  IMPORT_NOT_FOUND: 404,
  IMPORT_INVALID: 422,
  IMPORT_TOO_LARGE: 413,
  IMPORT_CONFLICT: 409,
  INTERNAL: 500,
};

const requestId = (): string => `req_${crypto.randomUUID()}`;

export const ok = (
  data: unknown,
  ack?: { readonly head?: number; readonly scopes?: ReadonlyArray<string> },
): Response => HttpResponse.json(successOf(data, requestId(), ack));

export const failure = (parts: FailureParts): Response =>
  HttpResponse.json(failureOf(parts, requestId()), {
    status: STATUS[parts.code],
    ...(parts.code === "STORE_UNAVAILABLE"
      ? { headers: { "retry-after": "1" } }
      : parts.code === "FEEDBACK_UNAVAILABLE"
        ? { headers: { "retry-after": "60" } }
        : {}),
  });

export const inputInvalid = (message: string, field: string): Response =>
  failure({ code: "INPUT_INVALID", message, field });
