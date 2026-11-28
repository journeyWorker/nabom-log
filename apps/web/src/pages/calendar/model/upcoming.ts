import type { Entry } from "~/entities/plan-item/index.ts";
import { addDays, type LocalDate } from "~/shared/lib/dates.ts";

/** How far ahead the calendar looks for the days that are coming. */
export const UPCOMING_DAYS = 30;
/** How many of them it shows. */
export const UPCOMING_ROWS = 3;

export interface UpcomingDay {
  readonly key: string;
  readonly date: LocalDate;
  readonly title: string;
  /** Days from today: 0 is today, 1 tomorrow, then `D-n`. */
  readonly away: number;
}

const daysBetween = (from: LocalDate, to: LocalDate): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * The days to look forward to, in date order, from today for 30 days: an event (category 기념일), an important plan
 * (중요일정) that is not done or postponed, and a red day. A plan over several days counts on its first day. Three at most;
 * the same title on the same day is one.
 */
export const upcomingOf = (
  today: LocalDate,
  entries: ReadonlyArray<Entry>,
  holidays: ReadonlyMap<LocalDate, string>,
): ReadonlyArray<UpcomingDay> => {
  const last = addDays(today, UPCOMING_DAYS);
  const found = new Map<string, UpcomingDay>();
  const put = (key: string, date: LocalDate, title: string): void => {
    if (date < today || date > last || found.has(`${date}|${title}`)) return;
    found.set(`${date}|${title}`, { key, date, title, away: daysBetween(today, date) });
  };
  for (const entry of entries) {
    if (entry.state !== "open") continue;
    if (entry.category === "anniversary" || entry.category === "important")
      put(entry.key, entry.on, entry.title);
  }
  for (const [date, name] of holidays) put(`holiday:${date}`, date, name);
  return [...found.values()]
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .slice(0, UPCOMING_ROWS);
};
