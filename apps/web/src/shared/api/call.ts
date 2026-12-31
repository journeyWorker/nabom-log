/**
 * The one place that talks to the server: `call(operation, input)` takes the HTTP method and path from the
 * operation, sends `QUERY` with a `{ where, sort, include }` body for a conditional read, and returns the envelope's
 * `data`. A write carries its `Idempotency-Key`. Every request ends: with the server's answer, or as a `NetworkError`
 * when none comes in `REQUEST_TIMEOUT_MS` (`UPLOAD_TIMEOUT_MS` for a photo's files); a write that timed out after the
 * server took it is sent again with the same key, and the server applies it once.
 */
import type { ErrorBody, HttpMeta } from "@nabom/contract";
import type { Body } from "@uppy/core";
import { Data, Duration, Effect, Option, Predicate, Schema } from "effect";
import {
  afterDelay,
  decodeJsonOption,
  encodeJsonEffect,
  fetchEffect,
  runBrowser,
  tryPromise,
} from "../runtime/index.ts";
import { clientHeaders } from "../telemetry/client-tag.ts";
import { ApiError, NetworkError, rememberError } from "./errors.ts";
import { hearHead } from "./journal-head.ts";
import {
  asText,
  type ListInput,
  type Members,
  type Page,
  type ReadOperation,
  type WriteOperation,
} from "./operation.ts";
import { beforeRequest, reportFailure } from "./session-end.ts";

type Envelope =
  | { readonly ok: true; readonly data: unknown; readonly meta: HttpMeta }
  | { readonly ok: false; readonly error: ErrorBody; readonly meta: HttpMeta };

const isEnvelope = (value: unknown): value is Envelope =>
  typeof value === "object" && value !== null && "ok" in value && "meta" in value;

const REQUEST_TIMEOUT = Duration.seconds(15);
const UPLOAD_TIMEOUT = Duration.seconds(60);

/** The longest a request waits for the server to answer, headers and body; past it the request is a `NetworkError`. */
export const REQUEST_TIMEOUT_MS = Duration.toMillis(REQUEST_TIMEOUT);
/** The same for a photo's files: two JPEGs go up over the slowest line the app is used on. */
export const UPLOAD_TIMEOUT_MS = Duration.toMillis(UPLOAD_TIMEOUT);

class ContractAnswerError extends Data.TaggedError("ContractAnswerError")<{
  readonly message: string;
}> {}

const withTimeoutEffect = <Result, E>(
  duration: Duration.Input,
  signal: AbortSignal | undefined,
  run: (own: AbortSignal) => Effect.Effect<Result, E>,
): Effect.Effect<Result, E> =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const own = new AbortController();
      const follow = (): void => own.abort(signal?.reason);
      if (signal?.aborted === true) follow();
      else signal?.addEventListener("abort", follow, { once: true });
      const cancelTimer = afterDelay(duration, () =>
        own.abort(new DOMException("the server did not answer in time", "TimeoutError")),
      );
      return { own, follow, cancelTimer };
    }),
    ({ own }) => run(own.signal),
    ({ follow, cancelTimer }) =>
      Effect.sync(() => {
        cancelTimer();
        signal?.removeEventListener("abort", follow);
      }),
  );

/**
 * Runs `run` with a signal that ends at `ms` or when `signal` (the caller's: a read that was cancelled) does, whichever
 * is first. A request that no answer comes to (the connection changed under a socket the browser keeps open: airplane
 * mode ended, a network handover) is otherwise waited for as long as the browser lets it, minutes, and whatever waits
 * for it (the outbox's flush, the reads that decide what a screen says) waits as long. The two signals are joined by
 * hand: `AbortSignal.any` and `AbortSignal.timeout` are not on every iOS the app is installed on.
 */
export const withTimeout = <Result>(
  ms: number,
  signal: AbortSignal | undefined,
  run: (own: AbortSignal) => Promise<Result>,
): Promise<Result> =>
  runBrowser(
    withTimeoutEffect(Duration.millis(ms), signal, (own) =>
      tryPromise(() => run(own)).pipe(
        Effect.catchTag("BrowserOperationError", (error) => Effect.die(error.cause)),
      ),
    ),
  );

const runBeforeRequest: Effect.Effect<void, ApiError | NetworkError> = tryPromise(() =>
  beforeRequest(),
).pipe(
  Effect.catchTag("BrowserOperationError", ({ cause }) =>
    cause instanceof ApiError || cause instanceof NetworkError
      ? Effect.fail(cause)
      : Effect.die(cause),
  ),
);

/**
 * What an answer is: the envelope's data, or the refusal it says (remembered, and heard once when it ends the login or
 * turns the build away). `signal` is the one the read was asked with: its answer's head is the read's own.
 */
const answerOf = (status: number, body: unknown, signal?: AbortSignal): unknown => {
  if (!isEnvelope(body)) throw new NetworkError();
  if (body.ok) {
    /* where the person's journal was: a write's answer, after it; a read's, when the read was made */
    hearHead(body.meta.head, signal);
    return body.data;
  }
  const error = new ApiError(body.error, status, body.meta.requestId);
  rememberError(error);
  reportFailure(error);
  throw error;
};

const answerEffect = (
  status: number,
  body: unknown,
  signal?: AbortSignal,
): Effect.Effect<unknown, ApiError | NetworkError> => {
  if (!isEnvelope(body)) return Effect.fail(new NetworkError());
  if (body.ok) {
    return Effect.sync(() => {
      /* where the person's journal was: a write's answer, after it; a read's, when the read was made */
      hearHead(body.meta.head, signal);
      return body.data;
    });
  }
  const error = new ApiError(body.error, status, body.meta.requestId);
  return Effect.sync(() => {
    rememberError(error);
    reportFailure(error);
  }).pipe(Effect.andThen(Effect.fail(error)));
};

const requestEffect = Effect.fnUntraced(function* (
  method: string,
  url: string,
  init: RequestInit,
  timeout: Duration.Input = REQUEST_TIMEOUT,
) {
  // a sign-out waiting for the server goes first; while it cannot, this request does not leave (it is a NetworkError)
  yield* runBeforeRequest;
  const { status, body } = yield* withTimeoutEffect(timeout, init.signal ?? undefined, (signal) =>
    Effect.gen(function* () {
      const headers = new Headers(init.headers);
      clientHeaders(headers);
      const response = yield* fetchEffect(url, {
        ...init,
        headers,
        method,
        credentials: "same-origin",
        signal,
      });
      const json: unknown = yield* tryPromise(() => response.json());
      return { status: response.status, body: json };
    }),
  ).pipe(
    // no answer in time, a connection that failed, or an answer that is not JSON: none of them is an answer a screen can read
    Effect.mapError((error) => new NetworkError({ cause: error.cause })),
  );
  return yield* answerEffect(status, body, init.signal ?? undefined);
});

/** `limit` and `cursor` are URL parameters; a cursor is the text the server gave, so anything else (no page before, a `null` a kept read brings back) is no cursor. */
const withPaging = (path: string, input: unknown): string => {
  const params = new URLSearchParams();
  if (Predicate.hasProperty(input, "limit") && input.limit !== undefined)
    params.set("limit", asText(input.limit));
  if (Predicate.hasProperty(input, "cursor") && typeof input.cursor === "string")
    params.set("cursor", input.cursor);
  const text = params.toString();
  return text === "" ? path : `${path}?${text}`;
};

const callEffect = Effect.fnUntraced(function* <In, Out>(
  operation: ReadOperation<In, Out>,
  input: In,
  signal?: AbortSignal,
) {
  const url = withPaging(operation.path(input), input);
  const init: RequestInit = {
    headers: { Accept: "application/json" },
    ...(signal === undefined ? {} : { signal }),
  };
  const data =
    operation.method === "GET"
      ? yield* requestEffect("GET", url, init)
      : yield* requestEffect("QUERY", url, {
          ...init,
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: yield* Effect.orDie(
            encodeJsonEffect(
              operation.body === undefined
                ? // the condition of the list: a member that is `undefined` is not sent
                  {
                    where: Predicate.hasProperty(input, "where") ? input.where : undefined,
                    sort: Predicate.hasProperty(input, "sort") ? input.sort : undefined,
                    include: Predicate.hasProperty(input, "include") ? input.include : undefined,
                  }
                : operation.body(input),
            ),
          ),
        });
  // the shape only: a length or a pattern the server has loosened since this build must not take the whole list away
  const answer = Schema.decodeUnknownOption(Schema.toType(operation.out), { disableChecks: true })(
    data,
  );
  // the message says nothing of what was in the answer: it is told to PostHog as a read that failed
  if (Option.isNone(answer))
    return yield* Effect.fail(
      new ContractAnswerError({
        message: `the answer to ${operation.name} is not what the contract says`,
      }),
    );
  return answer.value;
});

/** A read. A `QUERY` operation sends the condition as its body. */
export const call = <In, Out>(
  operation: ReadOperation<In, Out>,
  input: In,
  signal?: AbortSignal,
): Promise<Out> => runBrowser(callEffect(operation, input, signal));

/**
 * Every page of a list: follows `nextCursor` until there is none. `input.limit` is the page size (the collection's
 * own largest), so a long list is read in as few requests as the contract allows.
 */
export const callAll = <Item>(
  operation: ReadOperation<ListInput, Page<Item>>,
  input: ListInput,
  signal?: AbortSignal,
): Promise<Page<Item>> =>
  runBrowser(
    Effect.gen(function* () {
      const items: Array<Item> = [];
      let cursor: string | undefined;
      do {
        const page: Page<Item> = yield* callEffect(operation, { ...input, cursor }, signal);
        items.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor !== undefined);
      return { items };
    }),
  );

/** A write. The same key on every retry makes the server apply it once. */
export const send = <In>(
  operation: WriteOperation<In>,
  input: Members<In>,
  key: string,
): Promise<unknown> =>
  runBrowser(
    Effect.gen(function* () {
      const body = operation.body?.(input);
      const encoded = body === undefined ? undefined : yield* Effect.orDie(encodeJsonEffect(body));
      return yield* requestEffect(operation.method, operation.path(input), {
        headers: {
          Accept: "application/json",
          "Idempotency-Key": key,
          ...(encoded === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(encoded === undefined ? {} : { body: encoded }),
      });
    }),
  );

const classifyUploadCause = (
  cause: unknown,
  signal: AbortSignal | undefined,
): Effect.Effect<never, ApiError | NetworkError> => {
  if (cause instanceof ApiError || cause instanceof NetworkError) return Effect.fail(cause);
  // Uppy may wrap the error with the underlying request; the API's reply decides refusal vs retry.
  if (
    cause !== null &&
    typeof cause === "object" &&
    "cause" in cause &&
    cause.cause instanceof ApiError
  )
    return Effect.fail(cause.cause);
  if (signal?.aborted === true)
    return Effect.sync(() => signal.throwIfAborted()).pipe(
      Effect.andThen(Effect.fail(new NetworkError({ cause }))),
    );
  return Effect.fail(new NetworkError({ cause }));
};

/** One multipart request per photo, with both JPEG fields bundled together. */
export const upload = (
  path: string,
  form: FormData,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
  canSend?: () => boolean,
): Promise<unknown> =>
  runBrowser(
    Effect.gen(function* () {
      // Only a photo transfer needs Uppy; keep it out of the ordinary API chunk.
      const [{ default: Uppy }, { default: XHRUpload }] = yield* Effect.all(
        [tryPromise(() => import("@uppy/core")), tryPromise(() => import("@uppy/xhr-upload"))],
        { concurrency: "unbounded" },
      ).pipe(Effect.mapError((error) => new NetworkError({ cause: error.cause })));
      yield* runBeforeRequest;
      yield* Effect.sync(() => signal?.throwIfAborted());
      return yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          const uppy = new Uppy<Record<string, string>, Body>();
          const stop = (): void => uppy.cancelAll();
          signal?.addEventListener("abort", stop, { once: true });
          return { uppy, stop };
        }),
        ({ uppy }) =>
          Effect.gen(function* () {
            const meta: Record<string, string> = {};
            let result: unknown;
            let failure: unknown;
            uppy.use(XHRUpload, {
              endpoint: path,
              bundle: true,
              limit: 1,
              shouldRetry: () => false,
              onBeforeRequest: (xhr) => {
                const headers = new Headers({ Accept: "application/json" });
                clientHeaders(headers);
                headers.forEach((value, name) => xhr.setRequestHeader(name, value));
                xhr.timeout = UPLOAD_TIMEOUT_MS;
                xhr.ontimeout = xhr.onerror;
              },
              onAfterResponse: (xhr) => {
                const decoded = decodeJsonOption(xhr.responseText);
                if (Option.isNone(decoded)) throw new NetworkError();
                result = answerOf(xhr.status, decoded.value);
              },
              getResponseData: () => ({}),
            });
            for (const [field, value] of form) {
              if (typeof value === "string") {
                meta[field] = value;
                continue;
              }
              const id = uppy.addFile({ name: value.name, type: value.type, data: value });
              uppy.setFileState(id, { xhrUpload: { endpoint: path, fieldName: field } });
            }
            uppy.setMeta(meta);
            uppy.on("upload-error", (_file, error) => {
              failure = error;
            });
            if (onProgress !== undefined) {
              uppy.on("upload-progress", (file, { bytesTotal, bytesUploaded }) => {
                if (
                  file?.xhrUpload?.fieldName === "image" &&
                  typeof bytesTotal === "number" &&
                  bytesTotal > 0
                )
                  onProgress(bytesUploaded / bytesTotal);
              });
            }
            if (canSend?.() === false) return yield* Effect.fail(new NetworkError());
            const sent = yield* tryPromise(() => uppy.upload()).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                classifyUploadCause(cause, signal),
              ),
            );
            yield* Effect.sync(() => signal?.throwIfAborted());
            if (failure !== undefined) return yield* classifyUploadCause(failure, signal);
            if (sent?.successful?.length !== 2) return yield* Effect.fail(new NetworkError());
            onProgress?.(1);
            return result;
          }),
        ({ uppy, stop }) =>
          Effect.sync(() => {
            signal?.removeEventListener("abort", stop);
            uppy.destroy();
          }),
      );
    }),
  );

/** The query key of a read: `[operation, { where, sort, include }, { limit, cursor }]`. */
export const queryKeyOf = (
  operation: { readonly name: string },
  input: ListInput = {},
): ReadonlyArray<unknown> => [
  operation.name,
  { where: input.where, sort: input.sort, include: input.include },
  { limit: input.limit, cursor: input.cursor },
];
