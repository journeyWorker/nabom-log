import type { ErrorBody } from "@nabom/contract";
import { Data } from "effect";

/** The server answered with a failure envelope. `code` is what the screen decides on, never `message`. */
export class ApiError extends Data.TaggedError("ApiError")<{
  readonly message: string;
  readonly code: string;
  readonly hint: string;
  readonly retryable: boolean;
  readonly status: number;
  readonly requestId: string;
  readonly field: string | undefined;
  /** Why a refusal was made, when the code has more than one cause (a plan item conflict). A screen picks its sentence by it. */
  readonly reason: string | undefined;
}> {
  constructor(body: ErrorBody, status: number, requestId: string) {
    super({
      message: body.message,
      code: body.code,
      hint: body.hint,
      retryable: body.retryable,
      status,
      requestId,
      field: body.field,
      reason: body.details?.reason,
    });
  }
}

/** The request never got an answer: offline, or the server is not reachable. Writes stay queued. */
export class NetworkError extends Data.TaggedError("NetworkError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  constructor(options?: ErrorOptions) {
    super({ message: "unreachable", ...options });
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

/**
 * Why the last try of a read brought no answer to draw: none came (`unreachable`: it waits for a connection, `paused`,
 * or it ended as a `NetworkError`: no connection, a request that failed, no answer in time) or the server answered
 * with a failure of its own (`refused`: an `ApiError` of a 5xx: the server was there). A screen that shows what was
 * read before says which of the two (`useStaleMark`): no connection, or a read that could not be made. A refusal of the
 * request (a 4xx: a login that ended, a question the server does not take) is neither: it is said where it is decided
 * on, and the slot says nothing of it.
 */
export type ReadFailure = "unreachable" | "refused";

export const readFailureOf = (query: {
  readonly fetchStatus: string;
  readonly error: unknown;
}): ReadFailure | undefined =>
  query.fetchStatus === "paused" || query.error instanceof NetworkError
    ? "unreachable"
    : query.error instanceof ApiError && query.error.status >= 500
      ? "refused"
      : undefined;

/** The failure of several reads as one: no answer at all is said first (a connection is what the person can see to). */
export const firstFailure = (
  ...failures: ReadonlyArray<ReadFailure | undefined>
): ReadFailure | undefined =>
  failures.includes("unreachable")
    ? "unreachable"
    : failures.includes("refused")
      ? "refused"
      : undefined;

export const REVOKED_CODE = "MEMBER_DENIED";
export const UNSUPPORTED_CODE = "CLIENT_UNSUPPORTED";
/** The write of a key older than the server keeps its answers: it is not run again, and the person decides (rejected-records). */
export const EXPIRED_CODE = "OPERATION_EXPIRED";
/** The day's limit of reports: the server will take it again tomorrow. */
export const DAILY_LIMIT_CODE = "FEEDBACK_COUNT_TOO_LARGE";

const ENDS_SESSION: Readonly<Record<string, true>> = {
  AUTH_REQUIRED: true,
  AUTH_EXPIRED: true,
  [REVOKED_CODE]: true,
};

/**
 * The server says this person is no longer signed in: the login ended (401) or the invite was withdrawn (403). The
 * outbox stops on it without losing anything. Nothing else is a 403 of this kind: `ACCESS_DENIED` is an operator's
 * door, the person is still who they were.
 */
export const endsSession = (code: string): boolean => Object.hasOwn(ENDS_SESSION, code);

const recent: Array<{ readonly code: string; readonly requestId: string }> = [];

/** The last five failures' codes and request ids, kept on this device only; a report may attach them. */
export const recentErrors = (): ReadonlyArray<{
  readonly code: string;
  readonly requestId: string;
}> => [...recent];

export const rememberError = (error: Pick<ApiError, "code" | "requestId">): void => {
  recent.unshift({ code: error.code, requestId: error.requestId });
  recent.length = Math.min(recent.length, 5);
};
