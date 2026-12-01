import { useSyncExternalStore } from "react";
import { EXPANDED_FROM, MEDIUM_FROM } from "./breakpoints.ts";
import { isShortWindow, onWindowChange } from "./window-height.ts";

/**
 * What the window is, by its width (Material 3's window size classes, docs/design/service-v3/07-responsive.md 1): compact
 * under 600px, medium from 600px, expanded from 840px. The device's kind does not decide it: a tablet whose screen is shared is compact.
 */
export type WindowSize = "compact" | "medium" | "expanded";

export interface WindowClass {
  readonly size: WindowSize;
  /** How many columns a screen has: one under 600px or in a window under 480px tall (a phone turned on its side; the soft keyboard does not make it so, `window-height.ts`), two from 600px, three from 1200px. */
  readonly columns: 1 | 2 | 3;
  /** Where the tabs stand: under the screen (`bar`), or beside it (`rail`) from 840px and in a window under 480px tall. */
  readonly nav: "bar" | "rail";
}

const QUERIES = {
  medium: `(min-width: ${MEDIUM_FROM}px)`,
  expanded: `(min-width: ${EXPANDED_FROM}px)`,
  three: "(min-width: 1200px)",
} as const;

const subscribe = (notify: () => void): (() => void) => {
  const lists = Object.values(QUERIES).map((query) => window.matchMedia(query));
  for (const list of lists) list.addEventListener("change", notify);
  const stop = onWindowChange(notify);
  return () => {
    for (const list of lists) list.removeEventListener("change", notify);
    stop();
  };
};

/** The state as one string, so a read that changes nothing is the same value and draws nothing again. */
const read = (): string => {
  const holds = (key: keyof typeof QUERIES): boolean => window.matchMedia(QUERIES[key]).matches;
  /* a short window is one column whatever its width: the bar would cover what little there is, so the tabs stand beside it */
  const short = isShortWindow();
  const size = holds("expanded") ? "expanded" : holds("medium") ? "medium" : "compact";
  const columns = short ? 1 : holds("three") ? 3 : holds("medium") ? 2 : 1;
  return `${size}/${columns}/${short || holds("expanded") ? "rail" : "bar"}`;
};

const parse = (state: string): WindowClass => {
  const [size, columns, nav] = state.split("/");
  return {
    size: size === "expanded" ? "expanded" : size === "medium" ? "medium" : "compact",
    columns: columns === "3" ? 3 : columns === "2" ? 2 : 1,
    nav: nav === "rail" ? "rail" : "bar",
  };
};

const SERVER = "compact/1/bar";
const cache = new Map<string, WindowClass>();
const classOf = (state: string): WindowClass => {
  const kept = cache.get(state) ?? parse(state);
  cache.set(state, kept);
  return kept;
};

/** The window's class; it follows a fold, an unfold, a turn and a resize of the window. */
export function useWindowClass(): WindowClass {
  return classOf(useSyncExternalStore(subscribe, read, () => SERVER));
}
