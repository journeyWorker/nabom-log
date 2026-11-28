import { useSyncExternalStore } from "react";

/**
 * How tall the open bottom sheet is, so a toast can sit on its upper edge instead of behind it. A sheet reports its
 * height while it is open and takes it back when it starts to close; with none open the height is 0 and a toast sits
 * above the tab bar.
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

/** `px` 0 takes the sheet's height back. */
export const setSheetHeight = (owner: symbol, px: number): void => {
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

/** The height of the tallest open sheet in px, 0 with none open. */
export const useSheetHeight = (): number =>
  useSyncExternalStore(
    subscribe,
    () => top,
    () => 0,
  );
