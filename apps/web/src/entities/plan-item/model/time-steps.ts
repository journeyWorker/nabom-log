/**
 * How a block's time is moved (docs/design/service-v3/02-flows-and-wireframes.md 8 and 13): by a drag, which sticks to a
 * quarter of an hour, and by the buttons of `시간 맞추기`, which go five minutes at a time. A block is a quarter of an hour
 * long at least and stays inside its day (the last end is the last step of the wheel).
 */
import { makeTime, type ClockTime } from "~/shared/lib/clock.ts";
import { axisEnd, axisStart, DAY_MINUTES, MIN_MINUTES, toMinutes } from "./day-axis.ts";

export const DRAG_STEP = 15;
/** The buttons of `시간 맞추기` move five minutes, which is the step of the wheel. */
export const BUTTON_STEP = 5;
/** The latest end a drag gives for a span that begins at `start`: the last quarter of an hour before midnight, or the end of the axis after it. */
const lastDraggedEnd = (start: number): number =>
  start < DAY_MINUTES ? Math.floor((DAY_MINUTES - 5) / DRAG_STEP) * DRAG_STEP : axisEnd();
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

/**
 * The span a drag of `delta` minutes makes from `from`: its moved side on a quarter of an hour, a quarter long at least,
 * on the axis, and on one side of midnight (a time is a time of one calendar day: what begins before midnight ends
 * before it, and what begins after it stays after it).
 */
export const dragged = (from: Span, mode: DragMode, delta: number): Span => {
  if (mode === "body") {
    const length = from.end - from.start;
    let start = clamp(snap(from.start + delta), axisStart(), axisEnd() - MIN_MINUTES);
    const room = lastDraggedEnd(0) - length;
    if (start < DAY_MINUTES && start > room)
      start = start - room < DAY_MINUTES - start ? room : DAY_MINUTES;
    start = Math.min(start, lastDraggedEnd(start) - length);
    return { start, end: start + length };
  }
  if (mode === "end")
    return {
      start: from.start,
      end: clamp(snap(from.end + delta), from.start + MIN_MINUTES, lastDraggedEnd(from.start)),
    };
  return {
    start: clamp(
      snap(from.start + delta),
      from.end > DAY_MINUTES ? DAY_MINUTES : axisStart(),
      from.end - MIN_MINUTES,
    ),
    end: from.end,
  };
};

/** A time moved by `minutes`, kept on the day. */
export const shifted = (time: ClockTime, minutes: number): ClockTime => {
  const at = clamp(toMinutes(time) + minutes, 0, LAST_TIME);
  return makeTime(Math.floor(at / 60), at % 60);
};
