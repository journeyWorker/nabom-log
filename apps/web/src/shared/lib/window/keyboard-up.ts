import { useSyncExternalStore } from "react";
import { isKeyboardUp, isLandscapeWindow, onWindowChange, windowHeight } from "./window-height.ts";

/**
 * Whether the soft keyboard is up. The app asks Android Chrome to shrink the layout over the keyboard
 * (`interactive-widget=resizes-content`), so the window gets lower; iPhone Safari does not, and only what is seen of the
 * window (`VisualViewport`) gets lower: the keyboard is told from either made lower at the same width with a field that
 * takes typing in focus (`window-height.ts`).
 */
export function useKeyboardUp(): boolean {
  return useSyncExternalStore(onWindowChange, isKeyboardUp, () => false);
}

/** The window's own height, without the soft keyboard (`window-height.ts`); 0 where there is no window (the server). */
export function useWindowHeight(): number {
  return useSyncExternalStore(onWindowChange, windowHeight, () => 0);
}

/** Whether the window is wider than its own height, the soft keyboard not counted (`window-height.ts`). */
export function useLandscapeWindow(): boolean {
  return useSyncExternalStore(onWindowChange, isLandscapeWindow, () => false);
}
