import { useEffect, useEffectEvent } from "react";

/**
 * Esc takes away ONE thing, the one on top (D107), and this is the only place that decides which. A layer over the page
 * (a sheet, a dialog, a question) comes first and is not in the chain: it has its own Esc, and while one is in the
 * document, wherever the focus is, nothing here takes the key. What is in the chain joins while it is there (`useEscape`)
 * with its rank, and one listener asks only the highest of them. One Esc is one level.
 *
 * The listener is on the window and in the bubbling phase, so an element that has its own Esc (a field, a layer) takes it
 * first, and a key that something already took (`defaultPrevented`) is not asked again.
 */
export const ESCAPE_RANK = {
  /** A row carried by its handle: it goes back to where it was lifted and nothing is written. */
  carried: 0,
  /** A page over the window (`PageShell`: a form, the look back; from 600px a dialog over the scrim): left as its head's way out leaves it, asking first what would be lost. All of the screen behind it is held, so it comes before that screen's own. */
  layer: 1,
  /** A to-do in hand (`날짜에 놓기`): it is let go, as `그만두기` does. */
  held: 2,
  /** The page in the column beside the screen's own (the plan beside the day, the place column): left as its × does. */
  side: 3,
  /** A screen that stands as a dialog (from 600px, entered from a tab): left back to where it was opened from. */
  screen: 4,
} as const;

export type EscapeRank = (typeof ESCAPE_RANK)[keyof typeof ESCAPE_RANK];

interface Taker {
  readonly rank: EscapeRank;
  readonly take: () => void;
}

/** What is in the chain, in the order it joined: of two of one rank the later one is on top. */
const takers = new Set<Taker>();

const LAYER = "[role=dialog], [role=alertdialog]";

const escape = (event: KeyboardEvent): void => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  if (document.querySelector(LAYER) !== null) return;
  let top: Taker | undefined;
  for (const taker of takers) if (top === undefined || taker.rank <= top.rank) top = taker;
  if (top === undefined) return;
  event.preventDefault();
  top.take();
};

const join = (taker: Taker): (() => void) => {
  if (takers.size === 0) window.addEventListener("keydown", escape);
  takers.add(taker);
  return () => {
    takers.delete(taker);
    if (takers.size === 0) window.removeEventListener("keydown", escape);
  };
};

/**
 * Takes part in the chain while `active`: `take` is what Esc does when this is the highest one there. It is joined once
 * for as long as `active` and `rank` stand, and `take` is the latest one given at each render.
 */
export function useEscape(rank: EscapeRank, active: boolean, take: () => void): void {
  const took = useEffectEvent(take);
  useEffect(() => (active ? join({ rank, take: () => took() }) : undefined), [rank, active]);
}
