/**
 * Calendar dates as `YYYY-MM-DD` (a `LocalDate`: no time zone) and months as `YYYY-MM`. Those strings are the values
 * the screen, the store and the contract pass around. A `LocalDate` is a whole day number, so it is calculated on the
 * UTC day line with a plain `Date`'s UTC fields (no daylight saving, no host zone, no zone's rules to ask `Intl` for,
 * which a `TZDate` does at every step); only a moment ("today", the next day's start) needs a real zone.
 * This is the one file that imports date-fns.
 */
import { TZDate, tz } from "@date-fns/tz";
import { format } from "date-fns";
import { DateTime, Duration } from "effect";
import { m } from "../i18n/index.ts";
import { nowDate } from "../runtime/index.ts";
import { dayStartHour } from "./day/start.ts";

export type LocalDate = string;
export type YearMonth = string;

export const PROFILE_ZONE = "Asia/Seoul";

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^(\d{4})-(\d{2})$/;
const DATE_PATTERN = "yyyy-MM-dd";
const HOUR = Duration.hours(1);

const pad = (value: number): string => String(value).padStart(2, "0");

/** Midnight of the day on the UTC day line. A month or a day past its end rolls over; what is not a date is invalid. */
const dayOf = (date: LocalDate): Date => {
  const match = DATE.exec(date);
  const day = DateTime.toDateUtc(DateTime.makeUnsafe(0));
  day.setUTCFullYear(Number(match?.[1]), Number(match?.[2]) - 1, Number(match?.[3]));
  return day;
};

const monthStartOf = (month: YearMonth): Date => dayOf(`${month}-01`);

/** Day 0 of the month after is the last day of this one. */
const monthEndOf = (month: YearMonth): Date => {
  const day = monthStartOf(month);
  day.setUTCMonth(day.getUTCMonth() + 1, 0);
  return day;
};

/** The day of a `Date` on the UTC day line; what is not a date throws. */
const dateString = (day: Date): LocalDate => {
  const year = day.getUTCFullYear();
  if (Number.isNaN(year)) throw new RangeError("Invalid time value");
  return `${String(year).padStart(4, "0")}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
};

export const isYearMonth = (value: string): boolean => {
  const month = Number(MONTH.exec(value)?.[2]);
  return month >= 1 && month <= 12;
};

export const isLocalDate = (value: string): boolean => {
  if (!DATE.test(value) || !isYearMonth(monthOf(value))) return false;
  const { day } = partsOf(value);
  return day >= 1 && day <= daysInMonth(monthOf(value));
};

export const partsOf = (
  date: LocalDate,
): { readonly year: number; readonly month: number; readonly day: number } => {
  const match = DATE.exec(date);
  return { year: Number(match?.[1]), month: Number(match?.[2]), day: Number(match?.[3]) };
};

export const monthOf = (date: LocalDate): YearMonth => date.slice(0, 7);

export const makeDate = (year: number, month: number, day: number): LocalDate =>
  `${year}-${pad(month)}-${pad(day)}`;

/** 0 is Sunday. */
export const weekdayOf = (date: LocalDate): number => dayOf(date).getUTCDay();

export const addDays = (date: LocalDate, days: number): LocalDate => {
  const day = dayOf(date);
  day.setUTCDate(day.getUTCDate() + days);
  return dateString(day);
};

export const daysInMonth = (month: YearMonth): number => monthEndOf(month).getUTCDate();

export const shiftMonth = (month: YearMonth, by: number): YearMonth => {
  const day = monthStartOf(month);
  day.setUTCMonth(day.getUTCMonth() + by);
  return dateString(day).slice(0, -3);
};

export const firstDayOf = (month: YearMonth): LocalDate => `${month}-01`;
export const lastDayOf = (month: YearMonth): LocalDate => dateString(monthEndOf(month));

/**
 * Today's date in the profile's zone, as the person's day has it: the hours before the hour the day begins at belong to
 * yesterday (D65). A date that is only the calendar date of a moment (`dateOf`) does not move.
 */
export const todayOf = (now: Date = nowDate(), zone: string = PROFILE_ZONE): LocalDate =>
  dateOf(
    DateTime.toDateUtc(
      DateTime.makeUnsafe(now.getTime() - dayStartHour() * Duration.toMillis(HOUR)),
    ),
    zone,
  );

/** The calendar date of a moment in the profile's zone: what a report, an export or a clock shows, whatever hour the day begins at. */
export const dateOf = (moment: Date, zone: string = PROFILE_ZONE): LocalDate =>
  format(moment, DATE_PATTERN, { in: tz(zone) });

/** Milliseconds from `now` to the moment the person's next day begins: when today changes. */
export const msUntilNextDay = (now: Date = nowDate(), zone: string = PROFILE_ZONE): number => {
  const { year, month, day } = partsOf(todayOf(now, zone));
  return new TZDate(year, month - 1, day + 1, dayStartHour(), 0, 0, zone).getTime() - now.getTime();
};

/** The zone this device keeps its clock in (a name like `Asia/Seoul`), for a report; the calendar uses the profile's. */
export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Weeks of a month, Sunday first; a day outside the month is `undefined`. What is not a month has no weeks. */
export const monthGrid = (
  month: YearMonth,
): ReadonlyArray<ReadonlyArray<LocalDate | undefined>> => {
  const first = monthStartOf(month);
  const blank = first.getUTCDay();
  const days = daysInMonth(month);
  return Array.from({ length: Math.ceil((blank + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - blank + 1;
      return day >= 1 && day <= days ? `${monthOf(dateString(first))}-${pad(day)}` : undefined;
    }),
  );
};

/** The first day of the week (Sunday) that holds the date. */
export const weekStartOf = (date: LocalDate): LocalDate => {
  const day = dayOf(date);
  day.setUTCDate(day.getUTCDate() - day.getUTCDay());
  return dateString(day);
};

const SHORT = [
  m.common_weekday_short_0,
  m.common_weekday_short_1,
  m.common_weekday_short_2,
  m.common_weekday_short_3,
  m.common_weekday_short_4,
  m.common_weekday_short_5,
  m.common_weekday_short_6,
] as const;
const LONG = [
  m.common_weekday_long_0,
  m.common_weekday_long_1,
  m.common_weekday_long_2,
  m.common_weekday_long_3,
  m.common_weekday_long_4,
  m.common_weekday_long_5,
  m.common_weekday_long_6,
] as const;

/** `일`..`토` for a weekday number (0 is Sunday). */
export const weekdayShortLabel = (weekday: number): string => (SHORT[weekday] ?? SHORT[0])();

export const formatMonthTitle = (month: YearMonth): string => {
  const match = MONTH.exec(month);
  return m.common_month_title({ year: Number(match?.[1]), month: Number(match?.[2]) });
};

/**
 * What the head of a month screen says: this year's month by its number (`10월`), another year's with the year
 * (`2025년 10월`), so the title fits the tightest head (360px: title, status slot, `오늘`, the month's step and the menu).
 * The whole `2026년 10월` is the name a reader is given (`formatMonthTitle`).
 */
export const formatMonthHead = (month: YearMonth, today: LocalDate = todayOf()): string => {
  const match = MONTH.exec(month);
  if (!isOtherYear(month, today)) return m.common_month_short({ month: Number(match?.[2]) });
  return formatMonthTitle(month);
};

/** The month is not of today's year: its head carries the year (and is set a step smaller, to fit the tightest head). */
export const isOtherYear = (month: YearMonth, today: LocalDate = todayOf()): boolean =>
  Number(MONTH.exec(month)?.[1]) !== partsOf(today).year;

/** `11/26`, the user's notation for a date. */
export const formatShort = (date: LocalDate): string => {
  const { month, day } = partsOf(date);
  return m.common_short_date({ month, day });
};

/** `11/26`, and with its year (`2027/2/24`) when it is not this year's. */
export const formatShortWithYear = (date: LocalDate): string => {
  const { year, month, day } = partsOf(date);
  return year === partsOf(todayOf()).year
    ? formatShort(date)
    : m.common_short_date_with_year({ year, month, day });
};

/** `11/25 수`. */
export const formatShortWeekday = (date: LocalDate): string => {
  const { month, day } = partsOf(date);
  return m.common_short_date_weekday({ month, day, weekday: weekdayShortLabel(weekdayOf(date)) });
};

/** `11월 24일 화요일`. */
export const formatFullDate = (date: LocalDate): string => {
  const { month, day } = partsOf(date);
  return m.common_full_date({ month, day, weekday: (LONG[weekdayOf(date)] ?? LONG[0])() });
};
