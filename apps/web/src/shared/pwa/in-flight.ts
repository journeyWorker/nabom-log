/**
 * What the device is in the middle of keeping, in one place: a photo being made smaller, a draft or a write being put on the
 * device's store. The app is not drawn again (an update, `pwa/auto-update.ts`) while any of it runs, so a write is never cut
 * (D82). It is the way a worker's `waitUntil` does it: whoever starts such a thing hands its promise to `holdWhile`, and the
 * page that wants to draw itself again asks `isInFlight`, and is told (`onAllEnded`) when the last one is over.
 */

let running = 0;
const ended = new Set<() => void>();

/** `work` is kept in flight until it is done, whether it succeeds or fails; it is returned as it is. */
export const holdWhile = <T>(work: Promise<T>): Promise<T> => {
  running += 1;
  return work.finally(() => {
    running -= 1;
    if (running === 0) for (const listener of ended) listener();
  });
};

/** Something is being kept on the device now. */
export const isInFlight = (): boolean => running > 0;

/** `listener` is called each time the last thing in flight is over; the returned function stops it. */
export const onAllEnded = (listener: () => void): (() => void) => {
  ended.add(listener);
  return () => void ended.delete(listener);
};

/** Resolves when nothing is in flight: at once if nothing is. */
export const whenIdle = (): Promise<void> => {
  if (running === 0) return Promise.resolve();
  const { promise, resolve } = Promise.withResolvers<void>();
  const stop = onAllEnded(() => {
    stop();
    resolve();
  });
  return promise;
};
