import { m } from "~/shared/i18n/index.ts";
import { weekdayShortLabel } from "~/shared/lib/dates.ts";

/** `월 수 금`, `매일`, or `요일 없이` for a routine with no weekday. */
export const daysLabel = (days: ReadonlyArray<number>): string =>
  days.length === 0
    ? m.routine_no_weekday()
    : days.length === 7
      ? m.routine_every_day()
      : days.map(weekdayShortLabel).join(" ");
