import { Schema } from "effect";
import { previousDay } from "../calendar.ts";
import { Day } from "../day.ts";
import { Memo } from "../memo.ts";
import { Rrule } from "./recurrence.ts";
import {
  Actual,
  Category,
  DayTime,
  ItemParent,
  KeptWhen,
  Outcome,
  Place,
  PlaceChange,
  Placement,
  PlanItemId,
  SeriesId,
  Timed,
  Title,
} from "./values.ts";

/**
 * A plan item as the journal folds it. A postponement leaves the item where it was (`movedTo` is the trace) and makes a
 * new one (`movedFrom` is its source); all the items of one postponement chain share `chainRoot`: the first item's id,
 * or `<seriesId>/<day>` when the chain began on an occurrence of a repeat. `when` is there only for a plan at a time or
 * over several days (all day is the absence of it), `memo` only when there is a note.
 */
export const PlanItemState = Schema.Struct({
  id: PlanItemId,
  title: Title,
  category: Category,
  placement: Placement,
  when: Schema.optionalKey(KeptWhen),
  memo: Schema.optionalKey(Memo),
  /** The plan or event this to-do hangs on: it follows the plan when that is postponed, and stays when the plan is discarded (it is let go). */
  parent: Schema.optionalKey(ItemParent),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
  outcome: Outcome,
  doneOn: Schema.optionalKey(Day),
  /**
   * The day a to-do of the someday list was ticked (D69). It is not the day of the item, which has none: no day, calendar or
   * rate reads it, and only the month a to-do is counted in (the numbers of growth) does. A plan on a day has `doneOn` instead.
   */
  somedayDoneOn: Schema.optionalKey(Day),
  /** When it really was, once it is done and was at a time: it starts as the plan's own time and goes when it is reopened. */
  actual: Schema.optionalKey(Actual),
  /** Done as it was put on today from the someday list: a bonus, in no day's plan. Goes when it is reopened. */
  bonus: Schema.optionalKey(Schema.Literal(true)),
  movedTo: Schema.optionalKey(Placement),
  movedFrom: Schema.optionalKey(Schema.Struct({ id: Schema.String, on: Schema.optionalKey(Day) })),
  chainRoot: Schema.String,
  chainRootOn: Schema.optionalKey(Day),
});
export type PlanItemState = typeof PlanItemState.Type;

/** What a stretch of a repeat is: its words, its rule, and its time and memo. */
export const SeriesFace = Schema.Struct({
  title: Title,
  category: Category,
  rrule: Rrule,
  when: Schema.optionalKey(Timed),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
});
export type SeriesFace = typeof SeriesFace.Type;

/** A stretch of a repeat that begins on `from`: the repeat from there on, until the next stretch (`this and what follows`). */
export const SeriesSegment = Schema.Struct({ from: Day, ...SeriesFace.fields });
export type SeriesSegment = typeof SeriesSegment.Type;

/**
 * A repeat: what it is from its first day, and the stretches after that that were changed from a day on. `until` is the
 * last day it makes occurrences on, once it is ended. Its rule is the text of an RRULE (`recurrence.ts`).
 */
export const SeriesState = Schema.Struct({
  id: SeriesId,
  ...SeriesFace.fields,
  start: Day,
  until: Schema.optionalKey(Day),
  later: Schema.optionalKey(Schema.Array(SeriesSegment)),
});
export type SeriesState = typeof SeriesState.Type;

/** What was recorded on one occurrence, keyed by the day the rule made it (iCalendar's RECURRENCE-ID). */
export const OverrideState = Schema.Struct({
  seriesId: SeriesId,
  originalDate: Day,
  outcome: Schema.optionalKey(Outcome),
  doneOn: Schema.optionalKey(Day),
  /** When this occurrence really was, once it is done and was at a time. */
  actual: Schema.optionalKey(Actual),
  excluded: Schema.optionalKey(Schema.Boolean),
  movedTo: Schema.optionalKey(Placement),
  movedItemId: Schema.optionalKey(Schema.String),
  /** What this occurrence alone was changed to (`this one only`); `""` is a memo taken off, `allDay` a time taken off. */
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  when: Schema.optionalKey(DayTime),
  memo: Schema.optionalKey(Memo),
  /** `text: ""` is a place taken off for this occurrence alone; `outdoor: false` an outdoor mark taken off. */
  place: Schema.optionalKey(PlaceChange),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
export type OverrideState = typeof OverrideState.Type;

/** The rows a command reads, by key. A command loads what it decides on; nothing else is in it. */
export interface World {
  readonly items: ReadonlyMap<string, PlanItemState>;
  readonly series: ReadonlyMap<string, SeriesState>;
  readonly overrides: ReadonlyMap<string, OverrideState>;
  /** The orders of the lists (D100), by the list's name: its rows' names, first to last. */
  readonly orders: ReadonlyMap<string, ReadonlyArray<string>>;
}

export const EMPTY_WORLD: World = {
  items: new Map(),
  series: new Map(),
  overrides: new Map(),
  orders: new Map(),
};

/** The stretches of a repeat in order, each with the last day it covers (none for the last). */
export const segmentsOf = (
  series: SeriesState,
): ReadonlyArray<SeriesSegment & { readonly through?: string }> => {
  const base: SeriesSegment = {
    from: series.start,
    title: series.title,
    category: series.category,
    rrule: series.rrule,
    ...(series.when === undefined ? {} : { when: series.when }),
    ...(series.memo === undefined ? {} : { memo: series.memo }),
    ...(series.place === undefined ? {} : { place: series.place }),
    ...(series.outdoor === undefined ? {} : { outdoor: series.outdoor }),
  };
  const all = [base, ...(series.later ?? [])].toSorted((a, b) => (a.from < b.from ? -1 : 1));
  return all.map((segment, at) => {
    const next = all[at + 1];
    return next === undefined ? segment : { ...segment, through: previousDay(next.from) };
  });
};

/** The stretch of a repeat that a day falls in: the last one that began on or before it. */
export const segmentAt = (series: SeriesState, day: string): SeriesSegment =>
  segmentsOf(series).findLast((segment) => segment.from <= day) ??
  segmentsOf(series)[0] ?? {
    from: series.start,
    title: series.title,
    category: series.category,
    rrule: series.rrule,
  };

/** The place after a change: none given keeps it, text of no characters takes it off, anything else is the new place. */
export const placeAfter = (
  was: Place | undefined,
  change: PlaceChange | undefined,
): Place | undefined =>
  change === undefined
    ? was
    : change.text === ""
      ? undefined
      : { text: change.text, ...(change.region === undefined ? {} : { region: change.region }) };

/** Whether it is outdoors after a change: none given keeps it, `false` takes the mark off. */
export const outdoorAfter = (
  was: true | undefined,
  change: boolean | undefined,
): true | undefined => (change === undefined ? was : change ? true : undefined);

/** What an occurrence is: its stretch's face, then what was changed on that occurrence alone. */
export const faceOf = (
  series: SeriesState,
  day: string,
  override: OverrideState | undefined,
): SeriesFace => {
  const { from: _from, ...face } = segmentAt(series, day);
  const when =
    override?.when === undefined
      ? face.when
      : override.when.kind === "allDay"
        ? undefined
        : override.when;
  const memo =
    override?.memo === undefined ? face.memo : override.memo === "" ? undefined : override.memo;
  const place = placeAfter(face.place, override?.place);
  const outdoor = outdoorAfter(face.outdoor, override?.outdoor);
  return {
    title: override?.title ?? face.title,
    category: override?.category ?? face.category,
    rrule: face.rrule,
    ...(when === undefined ? {} : { when }),
    ...(memo === undefined ? {} : { memo }),
    ...(place === undefined ? {} : { place }),
    ...(outdoor === undefined ? {} : { outdoor }),
  };
};

export const overrideKey = (seriesId: string, originalDate: string): string =>
  `${seriesId}/${originalDate}`;

/**
 * The day a plan counts on: the day it is placed on, and for a plan over several days the last one (the sticker goes
 * there and the month counts it once). A plan of the someday list has none.
 */
export const lastDayOf = (state: Pick<PlanItemState, "placement" | "when">): string | undefined =>
  state.placement.kind !== "date"
    ? undefined
    : state.when?.kind === "span"
      ? state.when.to
      : state.placement.on;

/** Whether done before the day it was planned for: the fact of an early done. */
export const isEarly = (
  state: Pick<PlanItemState, "placement" | "when" | "doneOn" | "outcome">,
): boolean => {
  const planned = lastDayOf(state);
  return (
    state.outcome === "done" &&
    state.doneOn !== undefined &&
    planned !== undefined &&
    state.doneOn < planned
  );
};

/** Whether a done plan is an acorn: done before its day, or done as it was put on today from the someday list. */
export const isBonus = (
  state: Pick<PlanItemState, "placement" | "when" | "doneOn" | "outcome" | "bonus">,
): boolean => state.bonus === true || isEarly(state);

/**
 * When a plan that is done really was, at the moment it is done: the time it was planned at, as it was. A plan at a time with
 * no end, a plan all day or over several days has none (an end can be written for the first by `record-time`).
 */
export const actualOf = (
  when: { readonly kind: string; readonly start?: string; readonly end?: string } | undefined,
): Actual | undefined =>
  when?.kind === "timed" && when.start !== undefined && when.end !== undefined
    ? { start: when.start, end: when.end }
    : undefined;
