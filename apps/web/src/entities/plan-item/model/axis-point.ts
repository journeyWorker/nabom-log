/**
 * Where on the day a point of the screen is, for a row that is dragged over it: a free place of a time on its axis (the
 * hour long outline it would stand in, on a quarter of an hour), the band over the axis or the day shown as its list (the
 * day, with no time), a day of the small month of the place column (that day, with no time), or nowhere.
 */
import { Duration } from "effect";
import {
  AXIS_TOP_ROOM,
  axisEnd,
  axisStart,
  HOUR_PX,
  lastEndFor,
  MIN_SPAN,
  NEW_SPAN,
} from "./day-axis.ts";
import { DRAG_STEP, type Span } from "./time-steps.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Landing =
  | { readonly kind: "time"; readonly span: Span }
  | { readonly kind: "untimed" }
  | { readonly kind: "day"; readonly day: string };

/** The scroller of the day, the one the axis is in and the one that scrolls when a drag is at its edge. */
export const dayScroller = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("[data-slot=day-scroll]");

/**
 * Down to where the top of the scroll is covered (the window's y): by the line that stands over the hours once the band
 * has gone by, or by the head held over them. What is under it is not seen, so nothing lands there and a drag is at the
 * edge under it. The top of the scroll itself (`top`, when it is known already) when nothing covers it.
 */
export const coverEnd = (
  scroller: HTMLElement,
  top = scroller.getBoundingClientRect().top,
): number => {
  let end = top;
  for (const cover of scroller.querySelectorAll("[data-day-cover]"))
    end = Math.max(end, cover.getBoundingClientRect().bottom);
  return end;
};

/** Where the day's own rows begin: its list, or the band and the hours. The head over them is no place of the day. */
const ROWS = "[data-slot=day-list], [data-slot=untimed-band], [data-slot=time-axis]";

export const landingAt = ({ x, y }: Point): Landing | undefined => {
  /* a day of the small month (the place column): dropped on it a row is on that day with no time */
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-place-day]");
  const over = cell?.dataset["placeDay"];
  if (over !== undefined) return { kind: "day", day: over };
  const scroller = dayScroller();
  if (scroller === null) return undefined;
  const box = scroller.getBoundingClientRect();
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return undefined;
  const rows = scroller.querySelector(ROWS)?.getBoundingClientRect().top ?? box.top;
  if (y < Math.max(coverEnd(scroller, box.top), rows)) return undefined;
  /* the day shown as its list has no hours: a row dropped on it is on the day with no time */
  const axis = document.querySelector<HTMLElement>("[data-slot=time-axis]");
  if (axis === null) return { kind: "untimed" };
  const top = axis.getBoundingClientRect().top + AXIS_TOP_ROOM;
  if (y < top) return { kind: "untimed" };
  const minutes = axisStart() + ((y - top) / HOUR_PX) * 60;
  const minSpan = Duration.toMinutes(MIN_SPAN);
  const newSpan = Duration.toMinutes(NEW_SPAN);
  const start = Math.min(
    Math.floor(minutes / DRAG_STEP) * DRAG_STEP,
    lastEndFor(minutes) - minSpan,
    axisEnd() - newSpan,
  );
  return { kind: "time", span: { start, end: Math.min(start + newSpan, lastEndFor(start)) } };
};
