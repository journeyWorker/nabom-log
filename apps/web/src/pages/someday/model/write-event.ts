import { formatRrule, monthlyRrule, WEEKDAYS } from "@nabom/domain";
import { partsOf, weekdayOf, type LocalDate } from "~/shared/lib/dates.ts";

/** How an event repeats: not at all, or every year, month, week or day from its first day (no end: an end is put on its own page). */
export const REPEATS = ["none", "yearly", "monthly", "weekly", "daily"] as const;
export type Repeat = (typeof REPEATS)[number];

export const isRepeat = (value: string): value is Repeat => REPEATS.some((each) => each === value);

/**
 * The rule of a repeat that begins on `day`: every year on its month and day, every month on its day (the 29th to the
 * 31st keep a short month on its last day), every week on its weekday, every day.
 */
export const rruleOf = (repeat: Exclude<Repeat, "none">, day: LocalDate): string => {
  const { month, day: dayOfMonth } = partsOf(day);
  switch (repeat) {
    case "yearly":
      return formatRrule({
        freq: "YEARLY",
        interval: 1,
        byDay: [],
        byMonthDay: [dayOfMonth],
        byMonth: [month],
      });
    case "monthly":
      return monthlyRrule(dayOfMonth);
    case "weekly":
      return formatRrule({
        freq: "WEEKLY",
        interval: 1,
        byDay: [{ weekday: WEEKDAYS[(weekdayOf(day) + 6) % 7] ?? "MO" }],
        byMonthDay: [],
        byMonth: [],
      });
    case "daily":
      return formatRrule({ freq: "DAILY", interval: 1, byDay: [], byMonthDay: [], byMonth: [] });
  }
};

/** The days an event is on: one day, or a stretch from its first to its last. */
export interface Days {
  readonly from: LocalDate;
  readonly to?: LocalDate;
}

/** Several days: the last is after the first. */
export const isStretch = (days: Days | undefined): days is Required<Days> =>
  days?.to !== undefined && days.to !== days.from;
