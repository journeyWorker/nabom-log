import {
  daysInMonth,
  firstDayOf,
  monthOf,
  shiftMonth,
  todayOf,
  weekdayOf,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { TILE_GAP } from "~/shared/ui/index.ts";

/** The months before and after this one that the calendar goes on for: a hundred years each way. */
export const SPAN = 1200;
/** The line of a month's name over its weeks, and the room under its weeks. */
export const LABEL_PX = 32;
export const MONTH_PAD_PX = 8;

/** The weeks a month has (4, 5 or 6), Sunday first. */
export const weeksOf = (month: YearMonth): number =>
  Math.ceil((weekdayOf(firstDayOf(month)) + daysInMonth(month)) / 7);

/** The height of a month that has `weeks` rows of `tile` px: its name, its weeks and the room under them. */
export const blockHeight = (weeks: number, tile: number): number =>
  LABEL_PX + weeks * tile + (weeks - 1) * TILE_GAP + MONTH_PAD_PX;

/** The first month of the strip: `SPAN` months before this one. */
export const baseMonth = (today: LocalDate = todayOf()): YearMonth =>
  shiftMonth(monthOf(today), -SPAN);

/**
 * The months laid one under the other, from `base` for `2 * SPAN + 1` months, each as high as its weeks and the tile say.
 * The height of every month is known without drawing it, so the scroll is a plain height and only the months near the
 * window are drawn (`offsets[i]` is where month `i` begins; the last entry is the whole height).
 */
export interface Strip {
  readonly base: YearMonth;
  readonly tile: number;
  readonly offsets: ReadonlyArray<number>;
  readonly weeks: ReadonlyArray<number>;
}

const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const weeksCache = new Map<YearMonth, ReadonlyArray<number>>();
/* `weeksOf` of every month from `base`, counted on from the first: one date is read, not one for each of 2401 months while the calendar opens */
const weeksFrom = (base: YearMonth): ReadonlyArray<number> => {
  const found = weeksCache.get(base);
  if (found !== undefined) return found;
  const [year = 0, month = 0] = base.split("-").map(Number);
  let weekday = weekdayOf(firstDayOf(base));
  const made = Array.from({ length: 2 * SPAN + 1 }, (_, at) => {
    const index = month - 1 + (at % 12);
    const of = year + Math.floor(at / 12) + Math.floor(index / 12);
    const leap = index % 12 === 1 && of % 4 === 0 && (of % 100 !== 0 || of % 400 === 0);
    const days = (DAYS_IN[index % 12] ?? 0) + (leap ? 1 : 0);
    const weeks = Math.ceil((weekday + days) / 7);
    weekday = (weekday + days) % 7;
    return weeks;
  });
  weeksCache.set(base, made);
  return made;
};

export const stripOf = (base: YearMonth, tile: number): Strip => {
  const weeks = weeksFrom(base);
  const offsets: Array<number> = Array.from({ length: weeks.length + 1 }, () => 0);
  let at = 0;
  for (const [index, count] of weeks.entries()) {
    offsets[index] = at;
    at += blockHeight(count, tile);
  }
  offsets[weeks.length] = at;
  return { base, tile, offsets, weeks };
};

export const monthAt = (strip: Strip, index: number): YearMonth => shiftMonth(strip.base, index);

const monthsBetween = (from: YearMonth, to: YearMonth): number => {
  const [fromYear = 0, fromMonth = 0] = from.split("-").map(Number);
  const [toYear = 0, toMonth = 0] = to.split("-").map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
};

/** Where a month is in the strip; one that is out of it is the nearest end. */
export const indexOfMonth = (strip: Strip, month: YearMonth): number =>
  Math.min(strip.weeks.length - 1, Math.max(0, monthsBetween(strip.base, month)));

/**
 * Where the window stands for a month: its first week right under the weekday names, the line of its name over it out of
 * sight (the head names the month; a month's name is seen only where a scroll brings the next month in under the last).
 * C-22 of the design review of 2026.12.02-7: the line kept for the name and saying nothing was an empty band over the weeks.
 */
export const monthTop = (strip: Strip, index: number): number =>
  (strip.offsets[index] ?? 0) + LABEL_PX;

/** The month the offset falls in (the last one that begins at or before it). */
export const indexAtOffset = (strip: Strip, offset: number): number => {
  let low = 0;
  let high = strip.weeks.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((strip.offsets[middle] ?? 0) <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
};

/** The months to draw for a window `height` tall seen from `top`, with `buffer` px more over and under it. */
export const rangeAt = (
  strip: Strip,
  top: number,
  height: number,
  buffer: number,
): { readonly first: number; readonly last: number } => ({
  first: indexAtOffset(strip, Math.max(0, top - buffer)),
  last: indexAtOffset(strip, top + height + buffer),
});

/** The month that has the most of the window: the head names it. */
export const visibleIndex = (strip: Strip, top: number, height: number): number => {
  const { first, last } = rangeAt(strip, top, height, 0);
  let best = first;
  let most = -1;
  for (let at = first; at <= last; at += 1) {
    const begin = strip.offsets[at] ?? 0;
    const end = strip.offsets[at + 1] ?? begin;
    const seen = Math.min(end, top + height) - Math.max(begin, top);
    if (seen > most) {
      most = seen;
      best = at;
    }
  }
  return best;
};

/** Where the row of a day begins inside the strip. */
export const rowOffset = (strip: Strip, date: LocalDate): number => {
  const month = monthOf(date);
  const index = indexOfMonth(strip, month);
  const day = Number(date.slice(8, 10));
  const row = Math.floor((weekdayOf(firstDayOf(month)) + day - 1) / 7);
  return (strip.offsets[index] ?? 0) + LABEL_PX + row * (strip.tile + TILE_GAP);
};
