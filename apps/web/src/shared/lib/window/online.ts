import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void): (() => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

export const useOnline = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

let rereading = false;

/** Said by what reads again the reads that failed for want of a connection (`shared/sync/reread.ts`): it goes on, or it is done. */
export const sayRereading = (on: boolean): void => {
  rereading = on;
};

/** A read that fails now for want of a connection is read again by itself: when the connection is back, or, once it is, for as long as the reads that failed are being read again. */
export const readsByItself = (): boolean => !navigator.onLine || rereading;

const waiting = new Set<() => void>();
let returns = 0;
let attached = false;

const subscribeReturns = (notify: () => void): (() => void) => {
  // one listener for every reader: the count goes up once for a return of the connection, whoever asks
  if (!attached) {
    attached = true;
    window.addEventListener("online", () => {
      returns += 1;
      for (const wake of waiting) wake();
    });
  }
  waiting.add(notify);
  return () => waiting.delete(notify);
};

/**
 * How many times the connection has come back since the page opened (the browser's `online`). What could not be had with
 * no connection (a picture) is asked for again when this has changed since it failed. A reader that mounts after the
 * connection came back sees the count as it is, and asks for nothing again.
 */
export const useConnectionReturns = (): number =>
  useSyncExternalStore(
    subscribeReturns,
    () => returns,
    () => 0,
  );
