import { TZDate } from "@date-fns/tz";
import { Duration, Schema } from "effect";
import { DEFAULT_ZONE } from "./bundle.ts";
import { todayIn } from "./calendar.ts";

/** The hour a person's day begins at, in Korean time: a whole hour from 0 to 23. */
export const DayStart = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 23 }));
export type DayStart = typeof DayStart.Type;

/** A day begins at six in the morning until the person chooses another hour (D65). */
export const DEFAULT_DAY_START: DayStart = 6;

const HOUR = Duration.hours(1);

/**
 * The day a person is in at the instant `epochMs`: the calendar day of Korean time that many hours earlier, so that the
 * hours before the start still belong to the day before (at 01:30 with a start of six it is yesterday). Dates written
 * on records stay the calendar dates they were; only what "today" is moves.
 */
export const dayOf = (epochMs: number, dayStart: number): string =>
  todayIn(DEFAULT_ZONE, epochMs - dayStart * Duration.toMillis(HOUR));

/**
 * That day, and how many minutes into it the instant is, counted from its calendar midnight: a minute after midnight
 * is 1440 and more (01:30 of a day that began yesterday at six is 1530), so a time written on the day can be compared
 * with it whichever side of midnight it is.
 */
export const dayNowOf = (
  epochMs: number,
  dayStart: number,
): { readonly day: string; readonly minute: number } => {
  const at = new TZDate(epochMs, DEFAULT_ZONE);
  const day = dayOf(epochMs, dayStart);
  const minute = at.getHours() * 60 + at.getMinutes();
  return { day, minute: day === todayIn(DEFAULT_ZONE, epochMs) ? minute : minute + 1440 };
};

/** Whether a time of day (`HH:MM`) written on a day is before the hour the day begins: it is then the next morning's. */
export const isDawn = (time: string, dayStart: number): boolean => {
  const [hour = 0] = time.split(":").map(Number);
  return hour < dayStart;
};
