/**
 * Where the scroll of each day was left, for as long as the app is open: a day the person comes back to (a plan or the look
 * back closed, another tab and back) stands as it was left, and a day that is opened anew (`openDayAnew`, by whatever opens
 * it) begins at its own place. Here, and not with the day's page, because the ways to a day are on other screens too, and
 * the tab bar takes the day to its top.
 */
import type { LocalDate } from "./dates.ts";

/** What stood first in the part of the day that is seen, and how far from its top: found again in a window laid out another way. */
export interface DayAnchor {
  readonly find: string;
  readonly offset: number;
}

export interface DayPlace {
  readonly top: number;
  /** The band of what has no time was folded to its line, with this many px of the hours under the head; `undefined` when it was open. */
  readonly fold: number | undefined;
  /** Room was kept under a day that ends sooner than its head was held (`useDayScroll`). */
  readonly holds: boolean;
  /** Which of the day's boxes scrolled, and what stands over the date line in it: `top` counts from there. */
  readonly within: string;
  readonly over: number;
  /** None at the day's own top. */
  readonly anchor: DayAnchor | undefined;
}

const left = new Map<string, DayPlace>();

/** A day in one of its views: `beside`, the day that stands beside the calendar is another scroll than the day tab's. */
export const dayPlaceKey = (view: string, date: LocalDate, beside: boolean): string =>
  `${beside ? "beside " : ""}${view} ${date}`;

export const placeOfDay = (key: string): DayPlace | undefined => left.get(key);

export const leaveDayAt = (key: string, place: DayPlace): void => {
  left.set(key, place);
};

/** The day is opened anew, not come back to: it begins at its own place, in either view. */
export const openDayAnew = (date: LocalDate): void => {
  for (const key of left.keys()) if (key.endsWith(` ${date}`)) left.delete(key);
};

const waiting = new Set<(date: LocalDate) => void>();

/** The day that is shown goes back to its top when it is `date` (the lit tab pressed again). */
export const dayToTop = (date: LocalDate): void => {
  for (const tell of waiting) tell(date);
};

export const onDayToTop = (tell: (date: LocalDate) => void): (() => void) => {
  waiting.add(tell);
  return () => {
    waiting.delete(tell);
  };
};
