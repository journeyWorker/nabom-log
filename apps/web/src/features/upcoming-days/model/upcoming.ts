import { Duration } from "effect";
import type { Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { Category } from "~/shared/api/index.ts";
import { addDays, type LocalDate } from "~/shared/lib/dates.ts";

/** How far ahead the days that are coming are looked for. */
export const UPCOMING_WINDOW = Duration.days(30);
const ONE_DAY = Duration.days(1);
/** How many of them the 할 일 tab shows before `다가오는 날 모두 보기`, which opens the sheet that has all of them (the calendar's head opens the same sheet). */
export const UPCOMING_ROWS = 3;

export interface UpcomingDay {
  readonly key: string;
  /** The first day: it is before today for a plan over several days that has begun. */
  readonly date: LocalDate;
  /** The last day: `date` for one day. */
  readonly lastDate: LocalDate;
  readonly title: string;
  /** Days from today to the day (the first one that has not passed): 0 is today, 1 tomorrow, then `D-n`. */
  readonly away: number;
  /** A red day has no plan; an event or an important plan is the plan itself. */
  readonly entry: Entry | undefined;
}

/** How many days from `from` to `to` (negative when `to` is before). */
export const daysBetween = (from: LocalDate, to: LocalDate): number =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / Duration.toMillis(ONE_DAY),
  );

/** What a line of the days that are coming needs of one (the card's and the sheet's line, `UpcomingLine`): the calendar gives {@link lineOf} its days, the 할 일 tab gives its cards. */
export interface UpcomingLineData {
  readonly key: string;
  readonly title: string;
  /** The kind that gives the line its face; none for a red day. */
  readonly category: Category | undefined;
  /** The first day: it is before today for a plan over several days that has begun. */
  readonly day: LocalDate;
  /** The last day: `day` for one day. */
  readonly lastDay: LocalDate;
  /** The to-dos hanging on it, and how many are done. */
  readonly total: number;
  readonly done: number;
  /** Not done and on no day yet: the ones that wait to be put on a day. */
  readonly unplaced: number;
}

/** The line of a day the calendar knows: what hangs on it is read by the 할 일 tab only. */
export const lineOf = (day: UpcomingDay): UpcomingLineData => ({
  key: day.key,
  title: day.title,
  category: day.entry?.category,
  day: day.date,
  lastDay: day.lastDate,
  total: 0,
  done: 0,
  unplaced: 0,
});

/**
 * The days to look forward to, in date order, from today for 30 days: an event (category 이벤트), an important plan
 * (중요일정) that is not done or postponed, and a red day. A plan over several days counts from its first day, and from
 * today while it goes on. The same title on the same day is one. It is the one list of the calendar's `다가오는 날` (its
 * sheet, all of it) and of the 다가오는 날 group of the 할 일 tab (its first three, and the same sheet): D66.
 */
export const upcomingOf = (
  today: LocalDate,
  entries: ReadonlyArray<Entry>,
  holidays: ReadonlyMap<LocalDate, string>,
): ReadonlyArray<UpcomingDay> => {
  const last = addDays(today, Duration.toDays(UPCOMING_WINDOW));
  const found = new Map<string, UpcomingDay>();
  const put = (
    key: string,
    date: LocalDate,
    lastDate: LocalDate,
    title: string,
    entry: Entry | undefined,
  ): void => {
    const from = date < today ? today : date;
    if (lastDate < today || from > last || found.has(`${from}|${title}`)) return;
    found.set(`${from}|${title}`, {
      key,
      date,
      lastDate,
      title,
      away: daysBetween(today, from),
      entry,
    });
  };
  for (const entry of entries) {
    if (entry.state !== "open") continue;
    if (entry.category === "anniversary" || entry.category === "important")
      put(entry.key, entry.on, entry.lastOn ?? entry.on, entry.title, entry);
  }
  for (const [date, name] of holidays) put(`holiday:${date}`, date, date, name, undefined);
  return [...found.values()].toSorted(
    (a, b) =>
      (a.date < today ? today : a.date).localeCompare(b.date < today ? today : b.date) ||
      a.title.localeCompare(b.title),
  );
};

/** How far a day is, in the words the list and the button both use: `오늘`, `내일`, then `D-n`. One function, so the two never say it differently. */
export const awayText = (away: number): string =>
  away === 0
    ? m.calendar_upcoming_today()
    : away === 1
      ? m.calendar_upcoming_tomorrow()
      : m.calendar_upcoming_away({ count: away });
