/**
 * Reads asked in the same turn, made as one request (a day of twenty plans asks for the to-dos of twenty keys: that is one
 * read, not twenty). Each read keeps its own query; what it is answered with is its part of the one answer, and the
 * journal head that answer said is its own too (`hearHead` by its signal: `shared/outbox/settling.ts` orders it by it).
 * The request is taken back once every read that asked for it is: a batch whose reads all went before it left does not
 * leave, as no read of the app leaves for a screen that is gone.
 */
import { Effect } from "effect";
import { BrowserOperationError, forkBrowser, tryPromise } from "../runtime/index.ts";
import { answeredHead, hearHead } from "./journal-head.ts";

interface Waiting<Key, Part> {
  readonly key: Key;
  /** The read's own: a screen that went (a sign-out, another page) takes its read back. */
  readonly signal: AbortSignal;
  readonly resolve: (part: Part) => void;
  readonly reject: (error: unknown) => void;
}

/**
 * The read of one key, asked together with every key asked in the same turn: `ask` reads the keys (with the signal of the
 * batch), `part` is what one key is answered with.
 */
export const readTogether = <Key, Whole, Part>(
  ask: (keys: ReadonlyArray<Key>, signal: AbortSignal) => Promise<Whole>,
  part: (whole: Whole, key: Key) => Part,
): ((key: Key, signal: AbortSignal) => Promise<Part>) => {
  let waiting: Array<Waiting<Key, Part>> = [];
  const run = (batch: ReadonlyArray<Waiting<Key, Part>>): Effect.Effect<void> =>
    Effect.gen(function* () {
      const together = new AbortController();
      const takeBack = (): void => {
        if (batch.every((one) => one.signal.aborted)) together.abort();
      };
      for (const one of batch) one.signal.addEventListener("abort", takeBack, { once: true });
      takeBack();
      const whole = yield* tryPromise(() =>
        ask([...new Set(batch.map((one) => one.key))], together.signal),
      ).pipe(
        Effect.match({
          onSuccess: (value) => ({ ok: true as const, value }),
          onFailure: ({ cause }) => ({ ok: false as const, error: cause }),
        }),
      );
      if (!whole.ok) {
        for (const one of batch) one.reject(whole.error);
        return;
      }
      const head = answeredHead(together.signal);
      for (const one of batch) {
        const piece = yield* Effect.try({
          try: () => {
            hearHead(head, one.signal);
            return part(whole.value, one.key);
          },
          catch: (cause) => new BrowserOperationError({ cause }),
        }).pipe(
          Effect.match({
            onSuccess: (value) => ({ ok: true as const, value }),
            onFailure: ({ cause }) => ({ ok: false as const, error: cause }),
          }),
        );
        if (piece.ok) one.resolve(piece.value);
        else one.reject(piece.error);
      }
    });
  return (key, signal) => {
    const { promise, resolve, reject } = Promise.withResolvers<Part>();
    if (waiting.length === 0)
      queueMicrotask(() => {
        const batch = waiting;
        waiting = [];
        forkBrowser(run(batch));
      });
    waiting.push({ key, signal, resolve, reject });
    return promise;
  };
};
