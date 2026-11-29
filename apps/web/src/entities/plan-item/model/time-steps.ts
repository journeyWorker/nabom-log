/**
 * How a block's time is moved (docs/design/service-v3/02-flows-and-wireframes.md 8 and 13): by a drag, which sticks to a
 * quarter of an hour, and by the buttons of `시간 맞추기`, which go five minutes at a time. A block is a quarter of an hour
 * long at least and stays inside its day (the last end is the last step of the wheel).
 */
import { makeTime, type ClockTime } from "~/shared/lib/clock.ts";
import { DAY_MINUTES, MIN_MINUTES, toMinutes } from "./day-axis.ts";

export const DRAG_STEP = 15;
/** The buttons of `시간 맞추기` move five minutes, which is the step of the wheel. */
export const BUTTON_STEP = 5;
/** The latest end a drag gives: the last quarter of an hour that is on the day. */
const LAST_DRAGGED_END = Math.floor((DAY_MINUTES - 5) / DRAG_STEP) * DRAG_STEP;
const LAST_TIME = DAY_MINUTES - 5;

export interface Span {
  readonly start: number;
  readonly end: number;
}

/** What a hold on a block can move: its start, its end (the handles), or the whole of it (the body). */
export type DragMode = "start" | "end" | "body";

const snap = (minutes: number): number => Math.round(minutes / DRAG_STEP) * DRAG_STEP;
const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high);

/** The span a drag of `delta` minutes makes from `from`: its moved side on a quarter of an hour, a quarter long at least, inside the day. */
export const dragged = (from: Span, mode: DragMode, delta: number): Span => {
  if (mode === "body") {
    const length = from.end - from.start;
    const start = clamp(snap(from.start + delta), 0, Math.max(0, LAST_DRAGGED_END - length));
    return { start, end: start + length };
  }
  if (mode === "end")
    return {
      start: from.start,
      end: clamp(snap(from.end + delta), from.start + MIN_MINUTES, LAST_DRAGGED_END),
    };
  return { start: clamp(snap(from.start + delta), 0, from.end - MIN_MINUTES), end: from.end };
};

/** A time moved by `minutes`, kept on the day. */
export const shifted = (time: ClockTime, minutes: number): ClockTime => {
  const at = clamp(toMinutes(time) + minutes, 0, LAST_TIME);
  return makeTime(Math.floor(at / 60), at % 60);
};
