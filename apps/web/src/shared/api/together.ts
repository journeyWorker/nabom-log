/**
 * Reads asked in the same turn, made as one request (a day of twenty plans asks for the to-dos of twenty keys: that is one
 * read, not twenty). Each read keeps its own query; what it is answered with is its part of the one answer, and the
 * journal head that answer said is its own too (`hearHead` by its signal: `shared/outbox/settling.ts` orders it by it).
 * The request is taken back once every read that asked for it is: a batch whose reads all went before it left does not
 * leave, as no read of the app leaves for a screen that is gone.
 */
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
  const run = async (batch: ReadonlyArray<Waiting<Key, Part>>): Promise<void> => {
    const together = new AbortController();
    const takeBack = (): void => {
      if (batch.every((one) => one.signal.aborted)) together.abort();
    };
    for (const one of batch) one.signal.addEventListener("abort", takeBack, { once: true });
    takeBack();
    try {
      const whole = await ask([...new Set(batch.map((one) => one.key))], together.signal);
      const head = answeredHead(together.signal);
      for (const one of batch) {
        hearHead(head, one.signal);
        one.resolve(part(whole, one.key));
      }
    } catch (error) {
      for (const one of batch) one.reject(error);
    }
  };
  return (key, signal) => {
    const { promise, resolve, reject } = Promise.withResolvers<Part>();
    if (waiting.length === 0)
      queueMicrotask(() => {
        const batch = waiting;
        waiting = [];
        void run(batch);
      });
    waiting.push({ key, signal, resolve, reject });
    return promise;
  };
};
