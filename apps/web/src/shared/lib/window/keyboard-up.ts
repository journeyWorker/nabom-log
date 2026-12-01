import { useSyncExternalStore } from "react";
import { isKeyboardUp, onWindowChange } from "./window-height.ts";

/**
 * Whether the soft keyboard is up. The app asks Android Chrome to shrink the layout over the keyboard
 * (`interactive-widget=resizes-content`), so the window gets lower and `VisualViewport` has nothing left over to say
 * (`useVisibleArea` is 0 then): the keyboard is told from a window made lower at the same width with a field that takes
 * typing in focus (`window-height.ts`).
 */
export function useKeyboardUp(): boolean {
  return useSyncExternalStore(onWindowChange, isKeyboardUp, () => false);
}
