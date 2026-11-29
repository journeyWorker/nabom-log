/**
 * Where on the day's axis a point of the screen is, for a row that is dragged over it: a free place of a time (the hour
 * long outline it would stand in, on a quarter of an hour), the band over the axis (the day, with no time), a day of the
 * small month of the place column (that day, with no time), or nowhere.
 */
import { AXIS_TOP_ROOM, DAY_MINUTES, HOUR_PX, MIN_MINUTES, NEW_MINUTES } from "./day-axis.ts";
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

/** The last end a row put by a drag has: five minutes before midnight, the last step of the wheel. */
const LAST_END = DAY_MINUTES - 5;

export const landingAt = ({ x, y }: Point): Landing | undefined => {
  /* a day of the small month (the place column): dropped on it a row is on that day with no time */
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-place-day]");
  const over = cell?.dataset["placeDay"];
  if (over !== undefined) return { kind: "day", day: over };
  const scroller = dayScroller();
  const axis = document.querySelector<HTMLElement>("[data-slot=time-axis]");
  if (scroller === null || axis === null) return undefined;
  const box = scroller.getBoundingClientRect();
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return undefined;
  const top = axis.getBoundingClientRect().top + AXIS_TOP_ROOM;
  if (y < top) return { kind: "untimed" };
  const minutes = ((y - top) / HOUR_PX) * 60;
  const start = Math.min(
    Math.floor(minutes / DRAG_STEP) * DRAG_STEP,
    LAST_END - MIN_MINUTES,
    DAY_MINUTES - NEW_MINUTES,
  );
  return { kind: "time", span: { start, end: Math.min(start + NEW_MINUTES, LAST_END) } };
};
