import { cubicBezier } from "motion/react";
import { monotonicMillis } from "../../runtime/index.ts";
import { DURATIONS, EASES } from "./tokens.ts";

const SLIDE_MS = DURATIONS.base * 1000;
const slide = cubicBezier(...EASES.enter);
/** The frames a box that does not stay at its place is put back there for: one with no height of its own yet has one within these. */
const HOLD_FRAMES = 60;

/**
 * Takes the scroll of `element` to `top`, slid or at once, by writing it at each frame, and never by
 * `scrollTo({ behavior: "smooth" })` (or `scroll-behavior: smooth`). Chrome runs that one off the main thread: a page
 * that is busy hears nothing of it for a while, cannot tell whether it has ended, and what it writes to `scrollTop`
 * meanwhile has the part it has not heard of added to it, so the box goes past its place. It is there when two frames in
 * a row find it there (`stood`): a scroll the browser had not told of yet (the wheel's, a fling's) can still take it
 * away, and it is put back. `gaveUp`: it cannot stand there. What is returned stops the move where it is, and then
 * neither is called.
 */
export const moveScroll = (
  element: HTMLElement,
  top: number,
  slides: boolean,
  {
    stood,
    gaveUp,
  }: {
    readonly stood: () => void;
    readonly gaveUp: () => void;
  },
): (() => void) => {
  const from = element.scrollTop;
  if (!slides) element.scrollTop = top;
  const begun = monotonicMillis();
  let arrived = !slides;
  let found = 0;
  let held = 0;
  const next = (now: number): void => {
    if (arrived) {
      found = Math.abs(element.scrollTop - top) <= 1 ? found + 1 : 0;
      held += 1;
      if (found === 2) return stood();
      if (held > HOLD_FRAMES) return gaveUp();
    }
    /* a frame can be told a time just before the press it follows */
    const gone = Math.min(1, Math.max(0, (now - begun) / SLIDE_MS));
    arrived ||= gone === 1;
    element.scrollTop = arrived ? top : from + (top - from) * slide(gone);
    frame = requestAnimationFrame(next);
  };
  let frame = requestAnimationFrame(next);
  return () => cancelAnimationFrame(frame);
};
