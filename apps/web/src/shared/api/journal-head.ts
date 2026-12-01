/**
 * The end of the person's journal (`meta.head`, the server's count of their writes) as far as this page has heard: each
 * answer that says it moves it on, and it never goes back. A read asked when the page had heard `head` has every write up
 * to it, for the server had applied them before it said so: that is the one order the reads of the device are compared
 * by (`readHead`, `shared/auth/persist.ts`), never the device's clock, which can be put back.
 */
let heard = 0;

/** The server said its journal ends at `head` (an answer of a write), or the device's copy was read at it. */
export const hearHead = (head: number | undefined): void => {
  if (head !== undefined && head > heard) heard = head;
};

export const heardHead = (): number => heard;
