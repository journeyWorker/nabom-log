import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addMonths,
  compareAsc,
  differenceInCalendarDays,
  endOfMonth,
  format,
  getDay,
  isValid,
  parseISO,
  startOfMonth,
  subDays,
} from "date-fns";

/**
 * Calendar arithmetic on `YYYY-MM-DD` strings. The strings are the boundary (a `LocalDate` in the journal, in the
 * contract and in the store); every calculation is date-fns's. A date here has no time and no zone, so each is read as
 * a local calendar day and written back the same way; the one place a zone matters is {@link todayIn}.
 */
const DAY = "yyyy-MM-dd";

const readDay = (text: string): Date => parseISO(text);
const writeDay = (date: Date): string => format(date, DAY);

/** Whether `text` is a real calendar day written `YYYY-MM-DD` (2026-02-30 is not). */
export const isCalendarDate = (text: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && isValid(readDay(text));

/** The day after `day`. */
export const nextDay = (day: string): string => writeDay(addDays(readDay(day), 1));

/** The day before `day`. */
export const previousDay = (day: string): string => writeDay(subDays(readDay(day), 1));

/** The day `days` days after `day` (before it when negative). */
export const addDaysTo = (day: string, days: number): string =>
  writeDay(addDays(readDay(day), days));

/** The weekday of a day: 0 is Sunday, 6 is Saturday. */
export const weekdayOf = (day: string): number => getDay(readDay(day));

/** `YYYY-MM` of a day. */
export const monthOfDay = (day: string): string => day.slice(0, 7);

/** Whether `text` is a month written `YYYY-MM`. */
export const isMonth = (text: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

/** The first and the last day of a month `YYYY-MM`. */
export const monthBounds = (month: string): { readonly from: string; readonly to: string } => ({
  from: `${month}-01`,
  to: writeDay(endOfMonth(readDay(`${month}-01`))),
});

/** The months from `from` to `to`, both included (`YYYY-MM`); none when `to` is first. */
export const monthsBetween = (from: string, to: string): ReadonlyArray<string> =>
  monthStarts(`${from}-01`, `${to}-01`).map((start) => format(start, "yyyy-MM"));

/** The days from `from` to `to`; negative when `to` is first. */
export const spanDays = (from: string, to: string): number =>
  differenceInCalendarDays(readDay(to), readDay(from));

export const compareDays = (a: string, b: string): number => compareAsc(readDay(a), readDay(b));

/**
 * The calendar day it is now in `zone` (an IANA name such as `Asia/Seoul`) at the instant `epochMs`. The clock is the
 * caller's (Effect's `Clock`): this function only reads it in a zone.
 */
export const todayIn = (zone: string, epochMs: number): string =>
  writeDay(new TZDate(epochMs, zone));

/** The days of the months from the one of `from` to the one of `to`, first days only. */
const monthStarts = (from: string, to: string): ReadonlyArray<Date> => {
  const last = startOfMonth(readDay(to));
  const starts: Array<Date> = [];
  for (let at = startOfMonth(readDay(from)); compareAsc(at, last) <= 0; at = addMonths(at, 1))
    starts.push(at);
  return starts;
};
