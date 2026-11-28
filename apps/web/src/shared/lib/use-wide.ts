import { useSyncExternalStore } from "react";

/** From 840px on (an unfolded tablet, a landscape one) the app is wide: the tabs stand beside the screen, not under it. */
const WIDE = "(min-width: 840px)";

const subscribe = (notify: () => void): (() => void) => {
  const list = window.matchMedia(WIDE);
  list.addEventListener("change", notify);
  return () => list.removeEventListener("change", notify);
};

/** Whether the window is 840px wide or more; it follows a fold, an unfold and a turn of the device. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
