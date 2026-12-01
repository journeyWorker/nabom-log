/**
 * Where on the day a point of the screen is, for a row that is dragged over it: a free place of a time on its axis (the
 * hour long outline it would stand in, on a quarter of an hour), the band over the axis or the day shown as its list (the
 * day, with no time), a day of the small month of the place column (that day, with no time), or nowhere.
 */
import {
  AXIS_TOP_ROOM,
  axisEnd,
  axisStart,
  HOUR_PX,
  lastEndFor,
  MIN_MINUTES,
  NEW_MINUTES,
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

export const landingAt = ({ x, y }: Point): Landing | undefined => {
  /* a day of the small month (the place column): dropped on it a row is on that day with no time */
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-place-day]");
  const over = cell?.dataset["placeDay"];
  if (over !== undefined) return { kind: "day", day: over };
  const scroller = dayScroller();
  if (scroller === null) return undefined;
  const box = scroller.getBoundingClientRect();
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return undefined;
  /* the day shown as its list has no hours: a row dropped on it is on the day with no time */
  const axis = document.querySelector<HTMLElement>("[data-slot=time-axis]");
  if (axis === null) return { kind: "untimed" };
  const top = axis.getBoundingClientRect().top + AXIS_TOP_ROOM;
  if (y < top) return { kind: "untimed" };
  const minutes = axisStart() + ((y - top) / HOUR_PX) * 60;
  const start = Math.min(
    Math.floor(minutes / DRAG_STEP) * DRAG_STEP,
    lastEndFor(minutes) - MIN_MINUTES,
    axisEnd() - NEW_MINUTES,
  );
  return { kind: "time", span: { start, end: Math.min(start + NEW_MINUTES, lastEndFor(start)) } };
};
