import { useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

const subscribe = (notify: () => void): (() => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

const read = (): boolean => window.matchMedia(REDUCED).matches;

/**
 * Whether the device asks for reduced motion, followed while the screen is open: the setting turned on in the middle of
 * a step is the step's from the next frame (C-28 of the design review of 2026.12.02-7, round 3; D128). Motion's own
 * `useReducedMotion` reads the setting once, when a component is first drawn, so it is not used (arch rule
 * `reduced-motion-followed`).
 */
export const useReducedMotion = (): boolean => useSyncExternalStore(subscribe, read, () => false);
