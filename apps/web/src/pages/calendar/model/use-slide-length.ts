import { useState } from "react";
import type { Entry } from "~/entities/plan-item/index.ts";

/** The slide of the lines around one that was added is 200ms (D40); the slide of a line that went to its new time is 250ms. */
const ADDED_SLIDE = 0.2;
const MOVED_SLIDE = 0.25;

/**
 * How long the lines slide when they change places: a line that came or went (the set of lines is not the one drawn
 * before) slides the others in 200ms, and lines that are the same lines in another order (one went to its new time)
 * in 250ms. It is read in render from the lines drawn before, the way a sticker knows it was just changed.
 */
export function useSlideLength(lines: ReadonlyArray<Entry>): number {
  const keys = lines.map((entry) => entry.key).join("\u0000");
  const [seen, setSeen] = useState(keys);
  const [slides, setSlides] = useState(ADDED_SLIDE);
  if (seen !== keys) {
    setSeen(keys);
    const before = seen.split("\u0000").toSorted().join("\u0000");
    const now = keys.split("\u0000").toSorted().join("\u0000");
    setSlides(before === now ? MOVED_SLIDE : ADDED_SLIDE);
  }
  return slides;
}
