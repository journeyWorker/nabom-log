import type { ErrorBody } from "@nabom/contract";

/** The server answered with a failure envelope. `code` is what the screen decides on, never `message`. */
export class ApiError extends Error {
  readonly code: string;
  readonly hint: string;
  readonly retryable: boolean;
  readonly status: number;
  readonly requestId: string;
  readonly field: string | undefined;
  /** Why a refusal was made, when the code has more than one cause (a plan item conflict). A screen picks its sentence by it. */
  readonly reason: string | undefined;

  constructor(body: ErrorBody, status: number, requestId: string) {
    super(body.message);
    this.name = "ApiError";
    this.code = body.code;
    this.hint = body.hint;
    this.retryable = body.retryable;
    this.status = status;
    this.requestId = requestId;
    this.field = body.field;
    this.reason = body.details?.reason;
  }
}

/** The request never got an answer: offline, or the server is not reachable. Writes stay queued. */
export class NetworkError extends Error {
  constructor(options?: ErrorOptions) {
    super("unreachable", options);
    this.name = "NetworkError";
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

/**
 * Whether a read could not be made for want of a connection: it waits for one (`paused`) or it ended as a
 * `NetworkError` (no answer at all). A read the server answered with a refusal (`ApiError`: a 4xx, a 5xx) is not that: the
 * server was there, and what it said is the read's error, not the device's connection.
 */
export const readCouldNotBeMade = (query: {
  readonly fetchStatus: string;
  readonly error: unknown;
}): boolean => query.fetchStatus === "paused" || query.error instanceof NetworkError;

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

export const rememberError = (error: ApiError): void => {
  recent.unshift({ code: error.code, requestId: error.requestId });
  recent.length = Math.min(recent.length, 5);
};
