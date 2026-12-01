import { useSyncExternalStore } from "react";

/**
 * How much of the foot of the window is covered by something that stands over it (an open bottom sheet, a card that
 * floats over the foot of a page), counted up from the window's lower edge, so a toast can sit on its upper edge instead
 * of behind it or over it (as a snackbar sits on what it is anchored to). Each one reports its height while it is there
 * and takes it back when it starts to go; with none the height is 0 and a toast sits above the tab bar.
 */
const heights = new Map<symbol, number>();
const listeners = new Set<() => void>();
let top = 0;

const publish = (): void => {
  const next = Math.max(0, ...heights.values());
  if (next === top) return;
  top = next;
  for (const listener of listeners) listener();
};

/** `px` 0 takes the cover back. */
export const setFootCover = (owner: symbol, px: number): void => {
  if (px > 0) heights.set(owner, px);
  else heights.delete(owner);
  publish();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The height of the tallest cover of the foot in px, 0 with none. */
export const useFootCover = (): number =>
  useSyncExternalStore(
    subscribe,
    () => top,
    () => 0,
  );
