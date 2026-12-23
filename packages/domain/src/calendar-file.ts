import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { DEFAULT_ZONE, type ExportSnapshot } from "./bundle.ts";
import { Result } from "effect";
import { previousDay } from "./calendar.ts";
import { expandRrule } from "./schedule/expand.ts";
import { formatRrule, parseRrule } from "./schedule/recurrence.ts";
import { parentKey } from "./schedule/values.ts";
import {
  faceOf,
  type OverrideState,
  type PlanItemState,
  segmentAt,
  type SeriesFace,
  type SeriesSegment,
  type SeriesState,
  segmentsOf,
} from "./schedule/state.ts";

/**
 * The schedule as iCalendar (RFC 5545), for any calendar app to open (ADR 0014 decision 6). A plan is a `VTODO`; done is
 * `COMPLETED`, not done is `NEEDS-ACTION` and never `CANCELLED`; a repeat is an `RRULE` (a stretch of it that was changed from a day on is a repeat of
 * its own) with `RECURRENCE-ID` and `EXDATE` for what was recorded on its days; a postponement is `RELATED-TO` (RFC 9253) and `X-NABOM-MOVED-TO`;
 * a place is `LOCATION` (and `X-NABOM-REGION`, `X-NABOM-OUTDOOR`); a to-do that hangs on a plan or an event is `RELATED-TO;RELTYPE=PARENT` (the parent's first plan, or `<series>_<day>` for a day of a repeat).
 * A plan at a time has a floating `DTSTART` (and `DUE` for its end), one over several days a `DUE` on its last day, and a
 * memo is the `DESCRIPTION`. The someday list is a file of its own, its plans without a day. Export only: nothing here reads a calendar back.
 */
const CRLF = "\r\n";
const FOLD = 73;

const escapeText = (text: string): string =>
  text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll(/\r?\n/g, "\\n");

const encoder = new TextEncoder();

/** A line of at most 75 octets, longer ones continued on lines that begin with a space (RFC 5545 3.1). */
const fold = (line: string): string => {
  const parts: Array<string> = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    if (size + width > (parts.length === 0 ? FOLD : FOLD - 1)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += width;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
};

const dateOf = (day: string): string => day.replaceAll("-", "");
const stampOf = (epochMs: number): string =>
  format(new TZDate(epochMs, "UTC"), "yyyyMMdd'T'HHmmss'Z'");

/** A time on a day of the account's zone as the UTC time `COMPLETED` is written in (RFC 5545 3.8.2.1 requires UTC). */
const utcOf = (day: string, time: string): string => {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return stampOf(new TZDate(year, month - 1, date, hour, minute, 0, 0, DEFAULT_ZONE).getTime());
};

/**
 * The lines of a done plan: `COMPLETED` is the day it was done at midnight, or the end it really took when that is
 * written, in UTC; the start it really took is not in the standard and is `X-NABOM-ACTUAL-START`.
 */
const doneLines = (
  doneOn: string | undefined,
  actual: { readonly start: string; readonly end: string } | undefined,
): ReadonlyArray<string> => {
  if (doneOn === undefined) return [];
  if (actual === undefined) return [`COMPLETED:${dateOf(doneOn)}T000000Z`];
  return [
    `COMPLETED:${utcOf(doneOn, actual.end)}`,
    `X-NABOM-ACTUAL-START:${utcOf(doneOn, actual.start)}`,
  ];
};

const uid = (id: string): string => `${id.replaceAll("/", "_")}@nabom-log`;

interface Ctx {
  readonly stamp: string;
  readonly next: ReadonlyMap<string, string>;
}

const placementDay = (placement: PlanItemState["placement"]): string =>
  placement.kind === "date" ? placement.on : "someday";

/** `HHMM00` of a time `HH:MM`. */
const clockOf = (time: string): string => `${time.replace(":", "")}00`;

/**
 * Where a plan starts and ends: a day (`VALUE=DATE`), a day and a time that is floating (the hour on the wall of whoever
 * opens it, which is the plan's), or the days of a plan over several days (`DUE` is the last).
 */
const startLines = (day: string, when: PlanItemState["when"]): ReadonlyArray<string> => {
  if (when?.kind === "timed")
    return [
      `DTSTART:${dateOf(day)}T${clockOf(when.start)}`,
      ...(when.end === undefined ? [] : [`DUE:${dateOf(day)}T${clockOf(when.end)}`]),
    ];
  return [
    `DTSTART;VALUE=DATE:${dateOf(day)}`,
    ...(when?.kind === "span" ? [`DUE;VALUE=DATE:${dateOf(when.to)}`] : []),
  ];
};

/**
 * Where a plan is: `LOCATION` is the text (RFC 5545 3.8.1.7). No coordinates are kept, so there is no `GEO`; the outdoor mark
 * and the city, county or district are not in the standard and are `X-NABOM-OUTDOOR` and `X-NABOM-REGION`.
 */
const placeLines = (face: Pick<SeriesFace, "place" | "outdoor">): ReadonlyArray<string> => [
  ...(face.place === undefined ? [] : [`LOCATION:${escapeText(face.place.text)}`]),
  ...(face.place?.region === undefined ? [] : [`X-NABOM-REGION:${face.place.region}`]),
  ...(face.outdoor === true ? ["X-NABOM-OUTDOOR:TRUE"] : []),
];

const itemLines = (item: PlanItemState, ctx: Ctx): ReadonlyArray<string> => {
  const lines = ["BEGIN:VTODO", `UID:${uid(item.id)}`, `DTSTAMP:${ctx.stamp}`];
  lines.push(`SUMMARY:${escapeText(item.title)}`, `CATEGORIES:${escapeText(item.category)}`);
  if (item.placement.kind === "date") lines.push(...startLines(item.placement.on, item.when));
  if (item.memo !== undefined) lines.push(`DESCRIPTION:${escapeText(item.memo)}`);
  lines.push(...placeLines(item));
  if (item.outcome === "done") {
    lines.push("STATUS:COMPLETED", "PERCENT-COMPLETE:100");
    lines.push(...doneLines(item.doneOn, item.actual));
  } else lines.push("STATUS:NEEDS-ACTION");
  if (item.chainRoot !== item.id && !item.chainRoot.includes("/"))
    lines.push(`RELATED-TO;RELTYPE=FIRST:${uid(item.chainRoot)}`);
  // a to-do that hangs on a plan or an event names it: `RELTYPE=PARENT` is the default relation (RFC 5545 3.2.15, 3.8.4.5)
  if (item.parent !== undefined)
    lines.push(`RELATED-TO;RELTYPE=PARENT:${uid(parentKey(item.parent))}`);
  const next = ctx.next.get(item.id);
  if (next !== undefined) lines.push(`RELATED-TO;RELTYPE=NEXT:${uid(next)}`);
  if (item.movedTo !== undefined) lines.push(`X-NABOM-MOVED-TO:${placementDay(item.movedTo)}`);
  if (item.movedFrom !== undefined)
    lines.push(`X-NABOM-MOVED-FROM:${item.movedFrom.on ?? "someday"}`);
  lines.push("END:VTODO");
  return lines;
};

/** The day of an occurrence the way its repeat writes its start: a date, or a date and the time of its stretch. */
const occurrenceValue = (day: string, when: SeriesFace["when"]): string =>
  when === undefined ? `;VALUE=DATE:${dateOf(day)}` : `:${dateOf(day)}T${clockOf(when.start)}`;

/** The id of one stretch of a repeat: the first keeps the repeat's own, a later one is told by the day it begins. */
const stretchUid = (series: SeriesState, segment: SeriesSegment): string =>
  segment.from === series.start ? uid(series.id) : uid(`${series.id}_from_${segment.from}`);

const overrideLines = (
  series: SeriesState,
  override: OverrideState,
  ctx: Ctx,
): ReadonlyArray<string> => {
  const stretch = segmentAt(series, override.originalDate);
  const face = faceOf(series, override.originalDate, override);
  const lines = ["BEGIN:VTODO", `UID:${stretchUid(series, stretch)}`, `DTSTAMP:${ctx.stamp}`];
  lines.push(`RECURRENCE-ID${occurrenceValue(override.originalDate, stretch.when)}`);
  lines.push(`SUMMARY:${escapeText(face.title)}`, ...startLines(override.originalDate, face.when));
  if (face.memo !== undefined) lines.push(`DESCRIPTION:${escapeText(face.memo)}`);
  lines.push(...placeLines(face));
  if (override.outcome === "done") {
    lines.push("STATUS:COMPLETED", "PERCENT-COMPLETE:100");
    lines.push(...doneLines(override.doneOn, override.actual));
  } else lines.push("STATUS:NEEDS-ACTION");
  if (override.movedTo !== undefined)
    lines.push(`X-NABOM-MOVED-TO:${placementDay(override.movedTo)}`);
  lines.push("END:VTODO");
  return lines;
};

/**
 * The rule of a stretch with the end that is the repeat's or the next stretch's folded in: an `UNTIL` for the last
 * occurrence it makes, since a rule ends by `COUNT` or by `UNTIL`, not both.
 */
const stretchRule = (
  series: SeriesState,
  segment: SeriesSegment & { readonly through?: string },
): string => {
  const ends = [series.until, segment.through].filter((day) => day !== undefined);
  const end = ends.length === 0 ? undefined : ends.toSorted()[0];
  const parsed = parseRrule(segment.rrule);
  if (end === undefined || Result.isFailure(parsed)) return segment.rrule;
  const rule = parsed.success;
  if (rule.count !== undefined) {
    const made = expandRrule(segment.rrule, segment.from, segment.from, end);
    const last = made.at(-1);
    const { count: _count, ...rest } = rule;
    return formatRrule(
      last === undefined ? { ...rest, until: previousDay(segment.from) } : { ...rest, until: last },
    );
  }
  return formatRrule({
    ...rule,
    until: rule.until === undefined || rule.until > end ? end : rule.until,
  });
};

const seriesLines = (
  series: SeriesState,
  overrides: ReadonlyArray<OverrideState>,
  ctx: Ctx,
): ReadonlyArray<string> => {
  const lines: Array<string> = [];
  for (const segment of segmentsOf(series)) {
    const mine = overrides.filter(
      (each) => segmentAt(series, each.originalDate).from === segment.from,
    );
    lines.push("BEGIN:VTODO", `UID:${stretchUid(series, segment)}`, `DTSTAMP:${ctx.stamp}`);
    lines.push(
      `SUMMARY:${escapeText(segment.title)}`,
      `CATEGORIES:${escapeText(segment.category)}`,
    );
    lines.push(...startLines(segment.from, segment.when));
    if (segment.memo !== undefined) lines.push(`DESCRIPTION:${escapeText(segment.memo)}`);
    lines.push(...placeLines(segment));
    lines.push(`RRULE:${stretchRule(series, segment)}`);
    for (const gone of mine.filter((each) => each.excluded === true))
      lines.push(`EXDATE${occurrenceValue(gone.originalDate, segment.when)}`);
    lines.push("STATUS:NEEDS-ACTION", "END:VTODO");
    for (const each of mine.filter((one) => one.excluded !== true))
      lines.push(...overrideLines(series, each, ctx));
  }
  return lines;
};

const wrap = (lines: ReadonlyArray<string>): string =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//nabom-log//export 1//KO",
    "CALSCALE:GREGORIAN",
    ...lines,
    "END:VCALENDAR",
  ]
    .map(fold)
    .join(CRLF) + CRLF;

/** The two calendar files of a snapshot: the plans with a day and the repeats, and the someday plans (no order: iCalendar has none). */
export const calendarFiles = (
  schedule: Omit<ExportSnapshot["schedule"], "orders">,
  exportedAt: number,
): { readonly calendar: string; readonly someday: string } => {
  const next = new Map<string, string>();
  for (const item of schedule.items)
    if (item.movedFrom !== undefined) next.set(item.movedFrom.id, item.id);
  const ctx: Ctx = { stamp: stampOf(exportedAt), next };
  const dated = schedule.items.filter((item) => item.placement.kind === "date");
  const someday = schedule.items.filter((item) => item.placement.kind === "someday");
  return {
    calendar: wrap([
      ...dated.flatMap((item) => itemLines(item, ctx)),
      ...schedule.series.flatMap((series) =>
        seriesLines(
          series,
          schedule.overrides.filter((each) => each.seriesId === series.id),
          ctx,
        ),
      ),
    ]),
    someday: wrap(someday.flatMap((item) => itemLines(item, ctx))),
  };
};
