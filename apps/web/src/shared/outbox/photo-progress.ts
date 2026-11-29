import { useSyncExternalStore } from "react";

/**
 * How much of each photo's files has gone up (0 to 1), for the photos that are being sent right now in this window: the
 * tile of a photo that has not gone up yet shows it. A photo that is not being sent (it waits its turn, or no window is
 * sending it) has none, and its tile says only that it waits. It is for what the person sees and decides nothing.
 */
const sent = new Map<string, number>();
const listeners = new Set<() => void>();

const changed = (): void => {
  for (const listener of listeners) listener();
};

export const noteProgress = (id: string, fraction: number): void => {
  sent.set(id, Math.min(1, Math.max(0, fraction)));
  changed();
};

export const clearProgress = (id: string): void => {
  if (sent.delete(id)) changed();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** How much of the photo has gone up, or `undefined` while it is not being sent. */
export const usePhotoProgress = (id: string): number | undefined =>
  useSyncExternalStore(
    subscribe,
    () => sent.get(id),
    () => undefined,
  );
