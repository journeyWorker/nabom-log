/** The week of the day's head: seven days from Sunday, its name (`11월 넷째 주`), and the day a step of a week goes to. */
import { m } from "~/shared/i18n/index.ts";
import {
  addDays,
  makeDate,
  partsOf,
  weekdayOf,
  weekdayShortLabel,
  weekStartOf,
  type LocalDate,
} from "~/shared/lib/dates.ts";

export const weekOf = (date: LocalDate): ReadonlyArray<LocalDate> => {
  const first = weekStartOf(date);
  return Array.from({ length: 7 }, (_, index) => addDays(first, index));
};

const NTH = [
  m.day_week_nth_1,
  m.day_week_nth_2,
  m.day_week_nth_3,
  m.day_week_nth_4,
  m.day_week_nth_5,
  m.day_week_nth_6,
] as const;

/** The week of the month the day is in: the week that holds the 1st is the first (weeks begin on Sunday). */
export const weekNumberOf = (date: LocalDate): number => {
  const { year, month, day } = partsOf(date);
  return Math.ceil((day + weekdayOf(makeDate(year, month, 1))) / 7);
};

const nthOf = (date: LocalDate): string => (NTH[weekNumberOf(date) - 1] ?? NTH[5])();

/** `11월 넷째 주`: named by the month and the week of the day that is open. */
export const formatWeekTitle = (date: LocalDate): string =>
  m.day_week_title({ month: partsOf(date).month, nth: nthOf(date) });

const passedParts = (date: LocalDate) => ({
  nth: nthOf(date),
  day: partsOf(date).day,
  weekday: weekdayShortLabel(weekdayOf(date)),
});

/** `넷째 주 · 22일 화`: the week and the day, once the date line has gone by under the head. */
export const formatPassedTitle = (date: LocalDate): string => m.day_week_passed(passedParts(date));

/** What a reader is told of it: the weekday whole, and where the press goes (`넷째 주 · 22일 화요일, 맨 위로`). */
export const passedTitleLabel = (date: LocalDate): string =>
  m.day_week_passed_label(passedParts(date));

/** The same day of the week, a week before or after. */
export const stepWeek = (date: LocalDate, by: -1 | 1): LocalDate => addDays(date, by * 7);

/** How far a drag of the strip must go sideways to turn the week, and that it goes more sideways than up or down. */
export const SWIPE = 48;

/** The week a drag of the strip turns to: a step back (`-1`) or forward (`1`) for a drag long and sideways enough, `0` (it springs back) for any other. */
export const turnOfDrag = (offset: { readonly x: number; readonly y: number }): -1 | 0 | 1 =>
  Math.abs(offset.x) >= SWIPE && Math.abs(offset.x) > Math.abs(offset.y)
    ? offset.x < 0
      ? 1
      : -1
    : 0;
