import { RRuleTemporal } from "rrule-temporal";
import { Temporal } from "temporal-polyfill";
import { install } from "temporal-polyfill/shim";
import { addDaysTo, compareDays } from "../calendar.ts";

/**
 * The days a repeat rule makes (`recurrence.ts` says how a rule is written). The library behind it is `rrule-temporal`
 * (Temporal, so the polyfill where the runtime has none: workerd has none). It stands in a file of its own, with an
 * entry of its own (`@nabom/domain/expand`), because the web loads it after its first screen.
 */
// the library reads the global `Temporal` inside; workerd has none, so it is put there when the runtime lacks it
install();

const basic = (day: string): string => day.replaceAll("-", "");

const dayOfTemporal = (at: {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}): string =>
  `${String(at.year).padStart(4, "0")}-${String(at.month).padStart(2, "0")}-${String(at.day).padStart(2, "0")}`;

/** A day as the instant its UTC midnight (a date-only rule is read in UTC). */
const utcMidnight = (day: string) => Temporal.ZonedDateTime.from(`${day}T00:00:00+00:00[UTC]`);

/**
 * The days a rule makes between `from` and `to`, both included, counting from `start` (a `COUNT` counts from there and
 * nothing is made before it). The rule's own `UNTIL` ends it. Nothing is stored: a month's days are expanded each time.
 */
export const expandRrule = (
  rrule: string,
  start: string,
  from: string,
  to: string,
): ReadonlyArray<string> => {
  const first = compareDays(from, start) < 0 ? start : from;
  if (compareDays(first, to) > 0) return [];
  const made = new RRuleTemporal({
    rruleString: `DTSTART;VALUE=DATE:${basic(start)}\nRRULE:${rrule}`,
    temporal: Temporal,
  });
  return made
    .between(utcMidnight(first), utcMidnight(addDaysTo(to, 1)), true)
    .map(dayOfTemporal)
    .filter((day) => compareDays(day, first) >= 0 && compareDays(day, to) <= 0);
};
