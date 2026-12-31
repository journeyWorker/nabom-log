/**
 * The routes that carry a file, not an operation of the contract: a file received (`GET /v1/exports/{id}/bundle`, the
 * calendar files, `GET /v1/photos/{id}/image`) and a file sent (`POST /v1/imports?id=…`, the chosen bundle as the body).
 * They answer as every route does when they cannot (the failure envelope), and say the same things about the session and
 * the connection as `call.ts`, which is why they live next to it: a refusal is an `ApiError`, a connection that does not
 * answer is a `NetworkError`, and a login that ended is heard once (`session-end.ts`).
 */
import type { ErrorBody, HttpMeta } from "@nabom/contract";
import { Duration, Effect } from "effect";
import { afterDelay, fetchEffect, runBrowser, tryPromise } from "../runtime/index.ts";
import { clientHeaders } from "../telemetry/client-tag.ts";
import { ApiError, NetworkError, rememberError } from "./errors.ts";
import { beforeRequest, reportFailure } from "./session-end.ts";

interface FailureEnvelope {
  readonly ok: false;
  readonly error: ErrorBody;
  readonly meta: HttpMeta;
}

type Envelope = FailureEnvelope | { readonly ok: true; readonly data: unknown };

const isEnvelope = (value: unknown): value is Envelope =>
  typeof value === "object" && value !== null && "ok" in value && "meta" in value;

/** How long a file transfer waits for the server's answer (its headers) before it gives up: the connection did not carry it. */
const ANSWER_TIMEOUT = Duration.seconds(30);
const ANSWER_MS = Duration.toMillis(ANSWER_TIMEOUT);
/** The least a line is taken to carry, in bytes for each second: past `ANSWER_MS` a body is given the time it would take at this rate (50 KB/s, a poor mobile line). */
const SLOWEST_BYTES_PER_SECOND = 50 * 1024;
/** What a body of unknown length (no `Content-Length`) is taken to be, for the time it is given. */
const UNKNOWN_BYTES = 16 * 1024 * 1024;

/** The time a body of `bytes` is given: the wait for an answer, and what the size needs at the slowest line. */
const bodyDuration = (bytes: number): Duration.Duration =>
  Duration.millis(ANSWER_MS + Math.ceil((bytes / SLOWEST_BYTES_PER_SECOND) * 1000));

/**
 * A transfer's own signal: it ends when the timer `arm` runs out, or when the caller's `signal` does (a person who
 * stopped it). `stoppedByCaller` tells the two apart: a stop stays what it was, a timer that ran out is a connection
 * that did not carry the file (`NetworkError`).
 */
const guarded = (caller: AbortSignal | undefined) => {
  const own = new AbortController();
  let cancelTimer: (() => void) | undefined;
  const follow = (): void => own.abort(caller?.reason);
  if (caller?.aborted === true) follow();
  else caller?.addEventListener("abort", follow, { once: true });
  return {
    signal: own.signal,
    arm: (duration: Duration.Input): void => {
      cancelTimer?.();
      cancelTimer = afterDelay(duration, () =>
        own.abort(new DOMException("the server did not answer in time", "TimeoutError")),
      );
    },
    stoppedByCaller: (): boolean => caller?.aborted === true,
    release: (): void => {
      cancelTimer?.();
      cancelTimer = undefined;
      caller?.removeEventListener("abort", follow);
    },
  };
};

type Guard = ReturnType<typeof guarded>;

const runBeforeRequest: Effect.Effect<void, ApiError | NetworkError> = tryPromise(() =>
  beforeRequest(),
).pipe(
  Effect.catchTag("BrowserOperationError", ({ cause }) =>
    cause instanceof ApiError || cause instanceof NetworkError
      ? Effect.fail(cause)
      : Effect.die(cause),
  ),
);

/** A request that went out; a connection that does not answer is a `NetworkError`, a call that the caller stopped stays as it was. */
const send = (
  method: string,
  path: string,
  init: RequestInit,
  transfer: Guard,
  wait: Duration.Input = ANSWER_TIMEOUT,
): Effect.Effect<Response, ApiError | NetworkError> =>
  Effect.gen(function* () {
    yield* runBeforeRequest;
    const headers = new Headers(init.headers);
    clientHeaders(headers);
    transfer.arm(wait);
    return yield* fetchEffect(path, {
      ...init,
      headers,
      method,
      credentials: "same-origin",
      signal: transfer.signal,
    }).pipe(
      Effect.catchTag("BrowserFetchError", ({ cause }) =>
        transfer.stoppedByCaller() ? Effect.die(cause) : Effect.fail(new NetworkError({ cause })),
      ),
    );
  });

/** What the answer says, or a connection that gave no answer a screen can read. */
const envelopeOf = (response: Response): Effect.Effect<Envelope, NetworkError> =>
  Effect.gen(function* () {
    const body: unknown = yield* tryPromise(() => response.json()).pipe(
      Effect.mapError(({ cause }) => new NetworkError({ cause })),
    );
    if (!isEnvelope(body)) return yield* Effect.fail(new NetworkError());
    return body;
  });

/** The refusal an answer is: its code, remembered and, when it ends the login, heard once. */
const refusalOf = (body: FailureEnvelope, status: number): ApiError => {
  const error = new ApiError(body.error, status, body.meta.requestId);
  rememberError(error);
  reportFailure(error);
  return error;
};

/**
 * A file the server gives to its owner: its bytes, or the failure it answered with. `signal` stops the transfer. It
 * ends in any case: the answer is waited for `ANSWER_MS`, and the body for the time its size needs at the slowest line
 * (`Content-Length`).
 */
export const download = (path: string, signal?: AbortSignal): Promise<Blob> =>
  runBrowser(
    Effect.acquireUseRelease(
      Effect.sync(() => guarded(signal)),
      (transfer) =>
        Effect.gen(function* () {
          const response = yield* send("GET", path, {}, transfer);
          if (!response.ok) {
            const body = yield* envelopeOf(response);
            return yield* Effect.fail(
              body.ok ? new NetworkError() : refusalOf(body, response.status),
            );
          }
          const length = Number(response.headers.get("content-length"));
          transfer.arm(
            bodyDuration(Number.isFinite(length) && length > 0 ? length : UNKNOWN_BYTES),
          );
          return yield* tryPromise(() => response.blob()).pipe(
            Effect.catchTag("BrowserOperationError", ({ cause }) =>
              transfer.stoppedByCaller()
                ? Effect.die(cause)
                : Effect.fail(new NetworkError({ cause })),
            ),
          );
        }),
      (transfer) => Effect.sync(() => transfer.release()),
    ),
  );

/** A text sent as the body, as JSON; the answer is the envelope's `data`. It ends as `download` does, the time its size needs included. */
export const uploadJson = (path: string, text: string): Promise<unknown> =>
  runBrowser(
    Effect.acquireUseRelease(
      Effect.sync(() => guarded(undefined)),
      (transfer) =>
        Effect.gen(function* () {
          const response = yield* send(
            "POST",
            path,
            {
              headers: { Accept: "application/json", "Content-Type": "application/json" },
              body: text,
            },
            transfer,
            // the body goes up before the answer comes: the time the size needs is in the wait
            bodyDuration(text.length),
          );
          const body = yield* envelopeOf(response);
          if (body.ok) return body.data;
          return yield* Effect.fail(refusalOf(body, response.status));
        }),
      (transfer) => Effect.sync(() => transfer.release()),
    ),
  );

const hex = (digest: ArrayBuffer): string =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

const sha256Of = (blob: Blob) =>
  Effect.gen(function* () {
    const bytes = yield* tryPromise(() => blob.arrayBuffer());
    const digest = yield* tryPromise(() => crypto.subtle.digest("SHA-256", bytes));
    return hex(digest);
  });

/** The files of a photo as the server's route takes them (`POST /v1/photos`): `id`, `image`, `thumbnail` and their SHA-256. */
export const photoForm = (
  id: string,
  files: { readonly image: Blob; readonly thumbnail: Blob },
): Promise<FormData> =>
  runBrowser(
    Effect.gen(function* () {
      const form = new FormData();
      form.set("id", id);
      form.set("image", files.image, "image.jpg");
      form.set("thumbnail", files.thumbnail, "thumbnail.jpg");
      form.set("imageSha256", yield* sha256Of(files.image));
      form.set("thumbnailSha256", yield* sha256Of(files.thumbnail));
      return form;
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );
