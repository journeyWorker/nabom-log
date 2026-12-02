/**
 * The end of the person's journal (`meta.head`, the server's count of their writes). Every answer of the person's says
 * it: a write's, after what it did; a read's, where the journal was when the server made the read, so the read has every
 * write up to it. That is the one order the reads of the device are compared by (`readHead`, `shared/outbox/settling.ts`;
 * `keeps`, `shared/auth/persist.ts`), never the device's clock, which can be put back.
 *
 * Two things are kept: how far this page has heard the journal reach (it never goes back), and the head each read was
 * answered with, by the signal it was asked with (a read of several pages has the smallest: the oldest of its pages).
 */
let heard = 0;
const answered = new WeakMap<AbortSignal, number>();
const listeners = new Set<(head: number) => void>();

/**
 * The server said its journal ends at `head`: in the answer of a read asked with `signal`, or of a write (no signal), or
 * the device's copy was read at it.
 */
export const hearHead = (head: number | undefined, signal?: AbortSignal): void => {
  if (head === undefined) return;
  if (signal !== undefined) {
    const before = answered.get(signal);
    if (before === undefined || head < before) answered.set(signal, head);
  }
  if (head <= heard) return;
  heard = head;
  for (const listener of listeners) listener(head);
};

export const heardHead = (): number => heard;

/** The head the answers of the read asked with `signal` said: none when no answer of it said one (a read of nobody's). */
export const answeredHead = (signal: AbortSignal): number | undefined => answered.get(signal);

/** Calls `listener` each time the page hears the journal reach further. Returns how to stop. */
export const onHeadHeard = (listener: (head: number) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
