import { useLayoutEffect, useRef } from "react";
import { useCarry } from "./carry.ts";
import { DURATIONS, EASING } from "./tokens.ts";

const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * One number of a line that a person's press changes: when the value changes it rolls, the new number coming in over
 * `duration-base` while the old one leaves, and the number is one piece (`12` rolls as `12`, not by digit). The new
 * number comes up from below when it is more and down from above when it is less, a glyph's height; the old one leaves
 * the other way, in the same length and curve, so the two keep one distance. The width of the cell is the new number's
 * from the first frame; what stands after it is the line's to carry (`useCarry`). A change while it is on its way goes on
 * from where the number is seen. Only a number that changed moves.
 *
 * It is `transform` and `opacity` in Web Animations, which the compositor plays: a main thread that is busy does not
 * make it longer, and it is over (and the old number is gone) in the first frame after 200ms. A line that does not move
 * for a change (a read that came late, another day) is drawn again whole by its owner (`key`), so no roll is under way
 * for it. The cell is for the eye: what is read to a reader is the sentence the line puts beside it.
 */
export function Roll({
  value,
  shift = DURATIONS.base,
}: {
  readonly value: number;
  /** The length (seconds) of the carry of this cell when what is before it changes its length. */
  readonly shift?: number;
}) {
  const cell = useRef<HTMLSpanElement>(null);
  const now = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useCarry(cell, shift);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = value;
    const element = now.current;
    if (
      before === value ||
      element === null ||
      cell.current === null ||
      typeof element.animate !== "function" ||
      matchMedia(REDUCED).matches
    )
      return;
    const turn = value > before ? 1 : -1;
    const options = { duration: DURATIONS.base * 1000, easing: EASING.enter };
    // the number that was on its way is seen where it is now: that is where the old one leaves from
    const seen = getComputedStyle(element);
    const from = { transform: seen.transform, opacity: seen.opacity };
    for (const running of element.getAnimations()) running.cancel();
    element.animate(
      [
        { transform: `translateY(${turn * 100}%)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      options,
    );
    const old = document.createElement("span");
    old.textContent = String(before);
    old.setAttribute("aria-hidden", "true");
    old.className = "pointer-events-none absolute top-0 left-0 inline-block";
    cell.current.append(old);
    const leaving = old.animate([from, { transform: `translateY(${-turn * 100}%)`, opacity: 0 }], {
      ...options,
      fill: "forwards",
    });
    const gone = (): void => old.remove();
    leaving.finished.then(gone, gone);
  }, [value]);
  return (
    <span ref={cell} data-slot="roll" className="relative inline-block">
      <span ref={now} data-slot="roll-now" className="inline-block">
        {value}
      </span>
    </span>
  );
}
