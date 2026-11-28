import { Result, Schema } from "effect";
import { RRuleTemporal } from "rrule-temporal";
import { Temporal } from "temporal-polyfill";
import { install } from "temporal-polyfill/shim";
import { addDaysTo, compareDays, isCalendarDate } from "../calendar.ts";

/**
 * How a repeat is written and expanded. The rule is an iCalendar `RRULE` (RFC 5545 3.3.10), kept as its text and
 * expanded each time it is read: the occurrences are never stored. Only the rules the app makes are read, so what is
 * stored is what the editor can show again:
 *
 * - `FREQ=DAILY[;INTERVAL=n]`
 * - `FREQ=WEEKLY[;INTERVAL=n];BYDAY=MO,TH` (one or more weekdays)
 * - `FREQ=MONTHLY[;INTERVAL=n];BYMONTHDAY=26` (1 to 28, or -1 for the last day of every month)
 * - `FREQ=MONTHLY[;INTERVAL=n];BYMONTHDAY=31,-1;BYSETPOS=1` (29, 30 or 31, and the last day of a month that is too
 *   short for it: the month keeps the plan, ADR 0006)
 * - `FREQ=MONTHLY[;INTERVAL=n];BYDAY=2SA` (the first to the fourth weekday, or `-1` the last: there is no fifth)
 * - `FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=26`
 * - each with an end: none, `UNTIL=YYYYMMDD` or `COUNT=n` (not both)
 *
 * The first day is not in the rule: it is the day of the plan the repeat starts from. The occurrences are the days the
 * rule makes on and after it (a rule counts from there); the editor makes the rule from that day, so it is the first. The library behind `expand` is
 * `rrule-temporal` (Temporal, so the polyfill where the runtime has none: workerd has none).
 */
// the library reads the global `Temporal` inside; workerd has none, so it is put there when the runtime lacks it
install();

export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export type WeekdayCode = (typeof WEEKDAYS)[number];

export interface RecurrenceRule {
  readonly freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  readonly interval: number;
  /** `ordinal` is 1 to 4 or -1 (the last); none for a weekday of every week. */
  readonly byDay: ReadonlyArray<{ readonly ordinal?: number; readonly weekday: WeekdayCode }>;
  readonly byMonthDay: ReadonlyArray<number>;
  readonly byMonth: ReadonlyArray<number>;
  readonly bySetPos?: number;
  readonly count?: number;
  /** The last day the rule makes occurrences on, `YYYY-MM-DD`. */
  readonly until?: string;
}

const FREQS = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const;
const MAX_INTERVAL = 99;
const DAYS_OF_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const integer = (text: string): number | undefined =>
  /^-?\d+$/.test(text) ? Number(text) : undefined;

/** `YYYYMMDD` as a day, if it is one. */
const dayOfBasic = (text: string): string | undefined => {
  if (!/^\d{8}$/.test(text)) return undefined;
  const day = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`;
  return isCalendarDate(day) ? day : undefined;
};

const failed = (message: string): Result.Result<never, string> => Result.fail(message);

const parts = (text: string): Result.Result<ReadonlyMap<string, string>, string> => {
  const found = new Map<string, string>();
  for (const part of text.split(";")) {
    const at = part.indexOf("=");
    if (at <= 0) return failed(`"${part}" is not a part of a repeat rule: KEY=VALUE`);
    const key = part.slice(0, at);
    if (found.has(key)) return failed(`${key} is given twice`);
    found.set(key, part.slice(at + 1));
  }
  return Result.succeed(found);
};

const WEEKDAY_PART = /^(-1|[1-4])?(MO|TU|WE|TH|FR|SA|SU)$/;

const byDayOf = (text: string): Result.Result<RecurrenceRule["byDay"], string> => {
  const days: Array<RecurrenceRule["byDay"][number]> = [];
  for (const each of text.split(",")) {
    const match = WEEKDAY_PART.exec(each);
    if (match === null)
      return failed(
        /^[+-]?5/.test(each)
          ? "there is no fifth weekday: the last one is -1"
          : `${each} is not a weekday: MO TU WE TH FR SA SU, with 1 to 4 or -1 before it for the nth`,
      );
    const [, ordinal, weekday] = match;
    days.push({
      ...(ordinal === undefined ? {} : { ordinal: Number(ordinal) }),
      weekday: weekday as WeekdayCode,
    });
  }
  return Result.succeed(days);
};

const numbersOf = (
  text: string,
  what: string,
  ok: (n: number) => boolean,
  hint: string,
): Result.Result<ReadonlyArray<number>, string> => {
  const found: Array<number> = [];
  for (const each of text.split(",")) {
    const n = integer(each);
    if (n === undefined || !ok(n)) return failed(`${what} ${each} is not ${hint}`);
    found.push(n);
  }
  return Result.succeed(found);
};

/** Reads a rule of the forms above, or says in a sentence why not. */
export const parseRrule = (text: string): Result.Result<RecurrenceRule, string> =>
  Result.gen(function* () {
    const found = yield* parts(text);
    const known = [
      "FREQ",
      "INTERVAL",
      "BYDAY",
      "BYMONTHDAY",
      "BYMONTH",
      "BYSETPOS",
      "COUNT",
      "UNTIL",
    ];
    for (const key of found.keys())
      if (!known.includes(key)) return yield* failed(`${key} is not part of a repeat rule here`);
    const freq = FREQS.find((each) => each === found.get("FREQ"));
    if (freq === undefined) return yield* failed("FREQ is DAILY, WEEKLY, MONTHLY or YEARLY");
    const intervalText = found.get("INTERVAL");
    const interval = intervalText === undefined ? 1 : integer(intervalText);
    if (interval === undefined || interval < 1 || interval > MAX_INTERVAL)
      return yield* failed(`INTERVAL is 1 to ${MAX_INTERVAL}`);
    const dayText = found.get("BYDAY");
    const byDay = dayText === undefined ? [] : yield* byDayOf(dayText);
    const monthDayText = found.get("BYMONTHDAY");
    const byMonthDay =
      monthDayText === undefined
        ? []
        : yield* numbersOf(
            monthDayText,
            "the day",
            (n) => n === -1 || (n >= 1 && n <= 31),
            "-1 or 1 to 31",
          );
    const monthText = found.get("BYMONTH");
    const byMonth =
      monthText === undefined
        ? []
        : yield* numbersOf(monthText, "the month", (n) => n >= 1 && n <= 12, "1 to 12");
    const setText = found.get("BYSETPOS");
    const bySetPos = setText === undefined ? undefined : integer(setText);
    if (setText !== undefined && bySetPos !== 1) return yield* failed("BYSETPOS is 1 here");
    const countText = found.get("COUNT");
    const count = countText === undefined ? undefined : integer(countText);
    if (countText !== undefined && (count === undefined || count < 1))
      return yield* failed("COUNT is 1 or more");
    const untilText = found.get("UNTIL");
    const until = untilText === undefined ? undefined : dayOfBasic(untilText);
    if (untilText !== undefined && until === undefined)
      return yield* failed("UNTIL is a day, YYYYMMDD");
    if (count !== undefined && until !== undefined)
      return yield* failed("a rule ends by COUNT or by UNTIL, not both");
    const rule: RecurrenceRule = {
      freq,
      interval,
      byDay,
      byMonthDay,
      byMonth,
      ...(bySetPos === undefined ? {} : { bySetPos }),
      ...(count === undefined ? {} : { count }),
      ...(until === undefined ? {} : { until }),
    };
    return yield* shapeOf(rule);
  });

/** The forms of the list above: a rule that parses but is none of them is refused with what it lacks. */
const shapeOf = (rule: RecurrenceRule): Result.Result<RecurrenceRule, string> => {
  const { freq, byDay, byMonthDay, byMonth, bySetPos } = rule;
  const ordered = byDay.filter((each) => each.ordinal !== undefined);
  switch (freq) {
    case "DAILY":
      return byDay.length + byMonthDay.length + byMonth.length > 0 || bySetPos !== undefined
        ? failed("a daily repeat names only how many days apart")
        : Result.succeed(rule);
    case "WEEKLY":
      if (byDay.length === 0) return failed("a weekly repeat names at least one weekday");
      if (ordered.length > 0 || byMonthDay.length + byMonth.length > 0 || bySetPos !== undefined)
        return failed("a weekly repeat names weekdays, not days of a month");
      return Result.succeed(rule);
    case "MONTHLY": {
      if (byMonth.length > 0) return failed("a monthly repeat does not name months");
      if (byDay.length > 0) {
        if (byMonthDay.length > 0 || bySetPos !== undefined)
          return failed("a monthly repeat is a day of the month or the nth weekday, not both");
        return byDay.length === 1 && ordered.length === 1
          ? Result.succeed(rule)
          : failed("a monthly repeat on a weekday names one weekday with its place: 2SA, -1FR");
      }
      const [first, second] = byMonthDay;
      if (bySetPos === undefined) {
        if (byMonthDay.length !== 1) return failed("a monthly repeat names one day of the month");
        // RFC 5545 skips a month that lacks the day; here no month loses the plan, so these are written with the last day
        return first !== undefined && first >= 29
          ? failed(
              `the ${first}th keeps a short month on its last day: BYMONTHDAY=${first},-1;BYSETPOS=1 (or -1 for the last day of every month)`,
            )
          : Result.succeed(rule);
      }
      return byMonthDay.length === 2 && first !== undefined && first >= 29 && second === -1
        ? Result.succeed(rule)
        : failed("BYSETPOS=1 is the 29th, 30th or 31st with the last day: BYMONTHDAY=31,-1");
    }
    case "YEARLY": {
      if (byDay.length > 0 || bySetPos !== undefined)
        return failed("a yearly repeat names a month and a day");
      const [month] = byMonth;
      const [day] = byMonthDay;
      if (
        byMonth.length !== 1 ||
        byMonthDay.length !== 1 ||
        month === undefined ||
        day === undefined
      )
        return failed("a yearly repeat names one month and one day");
      return day >= 1 && day <= (DAYS_OF_MONTH[month - 1] ?? 31)
        ? Result.succeed(rule)
        : failed(`month ${month} has no day ${day}`);
    }
  }
};

/** The text of a rule, in the one order: the same rule is always the same text. */
export const formatRrule = (rule: RecurrenceRule): string =>
  [
    `FREQ=${rule.freq}`,
    ...(rule.interval === 1 ? [] : [`INTERVAL=${rule.interval}`]),
    ...(rule.byDay.length === 0
      ? []
      : [`BYDAY=${rule.byDay.map((each) => `${each.ordinal ?? ""}${each.weekday}`).join(",")}`]),
    ...(rule.byMonthDay.length === 0 ? [] : [`BYMONTHDAY=${rule.byMonthDay.join(",")}`]),
    ...(rule.byMonth.length === 0 ? [] : [`BYMONTH=${rule.byMonth.join(",")}`]),
    ...(rule.bySetPos === undefined ? [] : [`BYSETPOS=${rule.bySetPos}`]),
    ...(rule.count === undefined ? [] : [`COUNT=${rule.count}`]),
    ...(rule.until === undefined ? [] : [`UNTIL=${rule.until.replaceAll("-", "")}`]),
  ].join(";");

/** The rule in its one order, or why the text is not a rule. */
export const canonicalRrule = (text: string): Result.Result<string, string> =>
  Result.map(parseRrule(text), formatRrule);

/** A repeat rule as a Schema: the text of a rule this app reads. */
export const Rrule = Schema.String.check(
  Schema.makeFilter((text: string) => {
    const rule = parseRrule(text);
    return Result.isSuccess(rule) ? true : rule.failure;
  }),
);
export type Rrule = typeof Rrule.Type;

/** The rule of a monthly repeat the way the first version wrote it: day 1 to 31, or -1 for the last. */
export const monthlyRrule = (byMonthDay: number): string =>
  byMonthDay >= 29 && byMonthDay <= 31
    ? `FREQ=MONTHLY;BYMONTHDAY=${byMonthDay},-1;BYSETPOS=1`
    : `FREQ=MONTHLY;BYMONTHDAY=${byMonthDay}`;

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
