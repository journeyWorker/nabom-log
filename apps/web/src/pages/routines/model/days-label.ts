import { m } from "~/shared/i18n/index.ts";
import { weekdayShortLabel } from "~/shared/lib/dates.ts";

/** `월 수 금`, or `매일`. */
export const daysLabel = (days: ReadonlyArray<number>): string =>
  days.length === 7 ? m.routine_every_day() : days.map(weekdayShortLabel).join(" ");
