import { useSyncExternalStore } from "react";

/**
 * Whether this window is behind another (another tab in front of it, the screen off). Nothing is drawn of a window that
 * is, so it reads the device's store only when it comes to the front: every window that reads the store has a read of its
 * own in flight whenever another window writes, and a write waits for each of them. A window the browser keeps in the
 * background answers slowly (or not at all once frozen), and the write in the window in front would wait for it.
 */
export const isHidden = (): boolean =>
  typeof document !== "undefined" && document.visibilityState === "hidden";

/** `listener` is told each time this window goes behind another or comes to the front; returns the way to stop. */
export const onVisibility = (listener: () => void): (() => void) => {
  if (typeof document === "undefined") return () => undefined;
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};

/** `isHidden`, drawn again when it changes. */
export const useHidden = (): boolean => useSyncExternalStore(onVisibility, isHidden, () => false);
