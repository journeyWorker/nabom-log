import { useSyncExternalStore } from "react";

/** What is visible of the window over the soft keyboard. */
export interface VisibleArea {
  /** The visible height in px; `undefined` where the browser has no VisualViewport (and in jsdom). */
  readonly height: number | undefined;
  /** How much of the layout viewport's foot the keyboard covers, in px (0 with no keyboard). */
  readonly keyboard: number;
}

const NONE: VisibleArea = { height: undefined, keyboard: 0 };

// a browser without the API (and jsdom) answers undefined, an old one null
const viewportOf = (): VisualViewport | undefined => window.visualViewport ?? undefined;

const subscribe = (notify: () => void): (() => void) => {
  const viewport = viewportOf();
  if (viewport === undefined) return () => {};
  viewport.addEventListener("resize", notify);
  viewport.addEventListener("scroll", notify);
  return () => {
    viewport.removeEventListener("resize", notify);
    viewport.removeEventListener("scroll", notify);
  };
};

/** The state as one string, so a read that changes nothing is the same value and draws nothing again. */
const read = (): string => {
  const viewport = viewportOf();
  if (viewport === undefined) return "";
  const keyboard = Math.max(
    0,
    Math.round(window.innerHeight - viewport.height - viewport.offsetTop),
  );
  return `${Math.round(viewport.height)}/${keyboard}`;
};

const cache = new Map<string, VisibleArea>();
const areaOf = (state: string): VisibleArea => {
  if (state === "") return NONE;
  const kept = cache.get(state);
  if (kept !== undefined) return kept;
  const [height, keyboard] = state.split("/").map(Number);
  const area = { height, keyboard: keyboard ?? 0 };
  cache.set(state, area);
  return area;
};

/**
 * The part of the window the person sees (the VisualViewport API). iOS Safari, and Android Chrome by default, do not
 * shrink the layout viewport for the soft keyboard, so a layer fixed to `bottom: 0` goes behind it: `keyboard` is how
 * much it covers, and a layer stands that much higher (a bottom sheet) or that much shorter (a full layer).
 */
export function useVisibleArea(): VisibleArea {
  return areaOf(useSyncExternalStore(subscribe, read, () => ""));
}
