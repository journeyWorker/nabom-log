/**
 * The single browser Effect runtime and ambient capability boundary for `apps/web`.
 *
 * Keeps the browser bundle lean (no `effect/http` import) and preserves `globalThis.fetch` compatibility for relative
 * URLs, streaming responses, and jsdom/test stubs while routing runtime execution, clock reads, timers, JSON encoding
 * and decoding, logging, and Promise/event bridging through Effect.
 */
import {
  Cause,
  Clock,
  Data,
  type Duration,
  Effect,
  Exit,
  Fiber,
  Layer,
  ManagedRuntime,
  Schedule,
  Schema,
} from "effect";

/** A `fetch` call rejected before an HTTP response was received (offline, aborted, or network failure). */
export class BrowserFetchError extends Data.TaggedError("BrowserFetchError")<{
  readonly cause: unknown;
}> {}

/** An arbitrary browser Promise rejected at the Effect boundary. */
export class BrowserOperationError extends Data.TaggedError("BrowserOperationError")<{
  readonly cause: unknown;
}> {}

export const browserRuntime = ManagedRuntime.make(Layer.empty);

/**
 * Runs a browser Effect to a Promise, squashing the failure cause on exit so domain/API error instances (`ApiError`,
 * `NetworkError`, `PhotoUnreadable`, `DOMException`) remain intact for TanStack Query and callers.
 */
export const runBrowser = <A, E>(
  effect: Effect.Effect<A, E, never>,
  options?: { readonly signal?: AbortSignal | undefined },
): Promise<A> =>
  browserRuntime.runPromiseExit(effect, options).then((exit) => {
    if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
    return exit.value;
  });

/** Forks a browser Effect and returns an idempotent cleanup function that interrupts the fiber. */
export const forkBrowser = <A, E>(effect: Effect.Effect<A, E, never>): (() => void) => {
  const fiber = browserRuntime.runFork(effect);
  return () => {
    void browserRuntime.runFork(Fiber.interrupt(fiber));
  };
};

/** Current wall-clock time in milliseconds from the runtime `Clock`. */
export const nowMillis = (): number => browserRuntime.runSync(Clock.currentTimeMillis);

/** Current wall-clock `Date` built from `nowMillis()`. */
export const nowDate = (): Date => new Date(nowMillis());

/** Monotonic high-resolution timestamp in milliseconds for elapsed-time measurements. */
export const monotonicMillis = (): number => performance.now();

/** Schedules `fn` once after `duration` via Effect sleep; returns a cancel function. */
export const afterDelay = (duration: Duration.Input, fn: () => void): (() => void) =>
  forkBrowser(Effect.sleep(duration).pipe(Effect.andThen(Effect.sync(fn))));

/** Schedules `fn` repeatedly every `duration` via Effect sleep and `Schedule.spaced`; returns a cancel function. */
export const everyInterval = (duration: Duration.Input, fn: () => void): (() => void) =>
  forkBrowser(
    Effect.sleep(duration).pipe(
      Effect.andThen(Effect.repeat(Effect.sync(fn), Schedule.spaced(duration))),
    ),
  );

/** Generates a random UUID string. */
export const randomUuid = (): string => crypto.randomUUID();

/** Executes `globalThis.fetch` inside Effect, wrapping rejections in `BrowserFetchError`. */
export const fetchEffect = (
  input: RequestInfo | URL,
  init?: RequestInit,
): Effect.Effect<Response, BrowserFetchError> =>
  Effect.tryPromise({
    try: () => globalThis.fetch(input, init),
    catch: (cause) => new BrowserFetchError({ cause }),
  });

const jsonUnknown = Schema.fromJsonString(Schema.Unknown);

/** Encodes a value to a JSON string as an Effect. */
export const encodeJsonEffect = Schema.encodeEffect(jsonUnknown);

/** Decodes a JSON string to `unknown` as an Effect. */
export const decodeJsonEffect = Schema.decodeUnknownEffect(jsonUnknown);

/** Decodes a JSON string to `Option<unknown>` without throwing. */
export const decodeJsonOption = Schema.decodeUnknownOption(jsonUnknown);

/** Synchronous JSON serialization for non-Effect browser hooks (e.g. sync `localStorage` writes). */
export const encodeJsonSync = (value: unknown): string => JSON.stringify(value);

/** Logs a warning through the browser Effect runtime. */
export const logWarn = (message: string, cause?: unknown): void => {
  const base = Effect.logWarning(message);
  browserRuntime.runSync(cause === undefined ? base : base.pipe(Effect.annotateLogs({ cause })));
};

/** Logs an error through the browser Effect runtime. */
export const logError = (message: string, cause?: unknown): void => {
  const base = Effect.logError(message);
  browserRuntime.runSync(cause === undefined ? base : base.pipe(Effect.annotateLogs({ cause })));
};

/** Bridges a callback-based browser event/subscription into an Effect with optional cleanup on interruption. */
export const fromEventCallback = <A>(
  register: (resolve: (value: A) => void) => (() => void) | void,
): Effect.Effect<A> =>
  Effect.callback<A>((resume) => {
    const cleanup = register((value) => resume(Effect.succeed(value)));
    return cleanup === undefined ? undefined : Effect.sync(cleanup);
  });

/** Lifts a Promise-returning browser operation into an Effect with typed `BrowserOperationError`. */
export const tryPromise = <A>(thunk: () => Promise<A>): Effect.Effect<A, BrowserOperationError> =>
  Effect.tryPromise({
    try: thunk,
    catch: (cause) => new BrowserOperationError({ cause }),
  });
