import { useState } from "react";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** The slide of the lines around one that was added is 200ms (D40); the slide of a line that went to its new time is 250ms. */
const ADDED_SLIDE = 0.2;
const MOVED_SLIDE = 0.25;

/** How what stands under the day's lines follows them (`Follow`). */
export interface Slide {
  /** How long it slides, in seconds. */
  readonly slides: number;
  /** Counts the changes of the lines the person made: it slides when this changes, and only then. */
  readonly turn: number;
}

/**
 * How what stands under the lines follows a change of them. Only a change of the lines of the day that was drawn, read,
 * is the person's (a line written, put off, moved): it turns, and what is under them slides, 200ms when a line came or
 * went (the set of lines is not the one drawn before) and 250ms when the same lines stand in another order (one went to
 * its new time). The lines a read brings (the day's first, or another day's once the week strip or a swipe opened it)
 * do not turn it, and what is under them stands in its new place at once, as nothing the person did moved it (D40).
 * `date` is the day shown and `read` whether its own read is drawn (not another day's kept while it is read). It is read
 * in render from the lines drawn before, the way a sticker knows it was just changed.
 */
export function useSlideLength(lines: ReadonlyArray<Entry>, date: LocalDate, read: boolean): Slide {
  const keys = lines.map((entry) => entry.key).join("\u0000");
  const day = read ? date : undefined;
  const [seen, setSeen] = useState({ keys, day });
  const [slide, setSlide] = useState<Slide>({ slides: ADDED_SLIDE, turn: 0 });
  if (seen.keys !== keys || seen.day !== day) {
    setSeen({ keys, day });
    if (seen.day !== undefined && seen.day === day) {
      const before = seen.keys.split("\u0000").toSorted().join("\u0000");
      const now = keys.split("\u0000").toSorted().join("\u0000");
      setSlide({ slides: before === now ? MOVED_SLIDE : ADDED_SLIDE, turn: slide.turn + 1 });
    }
  }
  return slide;
}
