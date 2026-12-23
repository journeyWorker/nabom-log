import { EventEnvelope } from "@nabom/kernel";
import { Schema } from "effect";
import { Day } from "../day.ts";
import { Memo } from "../memo.ts";
import { Rrule } from "./recurrence.ts";
import {
  Actual,
  Category,
  DayTime,
  ItemParent,
  KeptWhen,
  LegacyRule,
  Place,
  PlaceChange,
  Placement,
  RowName,
  Timed,
  Title,
  When,
} from "./values.ts";

/**
 * The facts of the schedule (ADR 0004, 0006). Each says what happened, with the days it touches, so that the ranges of
 * the calendar it changes follow from the event alone. A field is only ever added; an event that changes meaning is a
 * new type.
 */
/**
 * `to` in an event is the last day of a plan over several days, there so that the ranges of the calendar the event
 * changes follow from the event alone; the event of a plan on one day has none.
 */
export const ItemAddedData = Schema.Struct({
  title: Title,
  category: Category,
  on: Day,
  when: Schema.optionalKey(KeptWhen),
  memo: Schema.optionalKey(Memo),
  parent: Schema.optionalKey(ItemParent),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
});
export const SomedayAddedData = Schema.Struct({
  title: Title,
  category: Category,
  memo: Schema.optionalKey(Memo),
  parent: Schema.optionalKey(ItemParent),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
});
/**
 * A plan changed in place, with no trace (a postponement is `ItemMoved`). `on` and `to` are where it was; `newOn` is the
 * day it is on now, `when` what it is now (`allDay` takes the time or the days off), `memo` the note now (`""` takes it off),
 * `place` where it is now (text of no characters takes it off) and `outdoor` whether it is outdoors now.
 */
export const ItemRevisedData = Schema.Struct({
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  on: Schema.optionalKey(Day),
  to: Schema.optionalKey(Day),
  newOn: Schema.optionalKey(Day),
  when: Schema.optionalKey(When),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceChange),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
/**
 * A plan done. `bonus` is there when it was done as it was put on today from the someday list (a to-do with no day, checked):
 * it was never in the day's plan, so it is not in the denominator and counts as an acorn.
 */
/**
 * A to-do hung on a plan or an event, or moved to another (`parent`); `on` and `to` are where the to-do is (none: the
 * someday list), so that the ranges of the calendar the event changes follow from it alone.
 */
export const ItemAttachedData = Schema.Struct({
  parent: ItemParent,
  on: Schema.optionalKey(Day),
  to: Schema.optionalKey(Day),
});
/** A to-do let go of what it hung on (`was`): the plan was discarded or no longer makes that day, or the person let it go. */
export const ItemDetachedData = Schema.Struct({
  was: ItemParent,
  on: Schema.optionalKey(Day),
  to: Schema.optionalKey(Day),
});
/**
 * The time a plan that is done really took, written or corrected (`start`, `end`): `on` and `to` are where the plan is (its
 * days), so that the ranges of the calendar the event changes follow from it alone. The plan's own time is not changed.
 */
export const ItemTimeRecordedData = Schema.Struct({
  on: Day,
  to: Schema.optionalKey(Day),
  start: Actual.fields.start,
  end: Actual.fields.end,
});
/** The same for one occurrence of a repeat. */
export const OccurrenceTimeRecordedData = Schema.Struct({
  originalDate: Day,
  start: Actual.fields.start,
  end: Actual.fields.end,
});
export const ItemDoneData = Schema.Struct({
  // a to-do of the someday list has no day: it is ticked where it is (`tickedOn`, D69), a plan on a day is done on `doneOn`
  on: Schema.optionalKey(Day),
  doneOn: Schema.optionalKey(Day),
  tickedOn: Schema.optionalKey(Day),
  to: Schema.optionalKey(Day),
  bonus: Schema.optionalKey(Schema.Literal(true)),
});
export const ItemReopenedData = Schema.Struct({
  on: Schema.optionalKey(Day),
  to: Schema.optionalKey(Day),
});
export const ItemDiscardedData = Schema.Struct({
  on: Schema.optionalKey(Day),
  to: Schema.optionalKey(Day),
});
/**
 * A postponement (`postponed`: from a day) or a promotion (`promoted`: from the someday list): the item stays, another is
 * made. `fromTo` and `toTo` are the last days of the plan where it was and where it is made, for a plan over several days.
 */
export const ItemMovedData = Schema.Struct({
  newId: Schema.String,
  from: Placement,
  to: Placement,
  kind: Schema.Literals(["postponed", "promoted"]),
  fromTo: Schema.optionalKey(Day),
  toTo: Schema.optionalKey(Day),
  /** The time the plan is made at on its new day: none keeps the time it had (all day for a to-do put on a day). */
  toWhen: Schema.optionalKey(Timed),
});
/** A whole chain given back: every item after the root goes, the root is open where it was. */
export const MoveChainRevertedData = Schema.Struct({
  root: Schema.String,
  rootPlacement: Placement,
  rootTo: Schema.optionalKey(Day),
  removed: Schema.Array(
    Schema.Struct({ id: Schema.String, placement: Placement, to: Schema.optionalKey(Day) }),
  ),
});
/**
 * A repeat begun. The first version wrote its monthly day as `rule`; the journal keeps those, and a new one writes the
 * text of the rule as `rrule`, with its time and memo.
 */
export const SeriesStartedData = Schema.Union([
  Schema.Struct({ title: Title, category: Category, rule: LegacyRule, start: Day }),
  Schema.Struct({
    title: Title,
    category: Category,
    rrule: Rrule,
    start: Day,
    when: Schema.optionalKey(Timed),
    memo: Schema.optionalKey(Memo),
    place: Schema.optionalKey(Place),
    outdoor: Schema.optionalKey(Schema.Literal(true)),
  }),
]);
/**
 * A repeat changed: for all of it (`all`: every stretch becomes this one), or from the occurrence on `from` (`following`:
 * a stretch begins there and the ones after it are gone). A day before it stays as it was either way. `allDay` takes the
 * time off, `""` the memo.
 */
export const SeriesRevisedData = Schema.Struct({
  scope: Schema.Literals(["all", "following"]),
  from: Schema.optionalKey(Day),
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  rrule: Schema.optionalKey(Rrule),
  when: Schema.optionalKey(DayTime),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceChange),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
/** One occurrence changed on its own: its words, its time, its memo, its place. */
export const OccurrenceRevisedData = Schema.Struct({
  originalDate: Day,
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  when: Schema.optionalKey(DayTime),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceChange),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
export const SeriesEndedData = Schema.Struct({ until: Day });
export const OccurrenceDoneData = Schema.Struct({ originalDate: Day, doneOn: Day });
export const OccurrenceReopenedData = Schema.Struct({ originalDate: Day });
export const OccurrenceExcludedData = Schema.Struct({ originalDate: Day });
export const OccurrenceMovedData = Schema.Struct({
  originalDate: Day,
  newId: Schema.String,
  to: Placement,
});
/** A list put in an order (D100), named by the subject (`day:<day>`, `someday`, `children:<key>`, `upcoming`): its rows, first to last. */
export const ListReorderedData = Schema.Struct({ order: Schema.Array(RowName) });

export const ItemAdded = EventEnvelope("schedule/ItemAdded", ItemAddedData);
export const SomedayAdded = EventEnvelope("schedule/SomedayAdded", SomedayAddedData);
export const ItemRevised = EventEnvelope("schedule/ItemRevised", ItemRevisedData);
export const ItemAttached = EventEnvelope("schedule/ItemAttached", ItemAttachedData);
export const ItemDetached = EventEnvelope("schedule/ItemDetached", ItemDetachedData);
export const ItemTimeRecorded = EventEnvelope("schedule/ItemTimeRecorded", ItemTimeRecordedData);
export const OccurrenceTimeRecorded = EventEnvelope(
  "schedule/OccurrenceTimeRecorded",
  OccurrenceTimeRecordedData,
);
export const ItemDone = EventEnvelope("schedule/ItemDone", ItemDoneData);
export const ItemReopened = EventEnvelope("schedule/ItemReopened", ItemReopenedData);
export const ItemDiscarded = EventEnvelope("schedule/ItemDiscarded", ItemDiscardedData);
export const ItemMoved = EventEnvelope("schedule/ItemMoved", ItemMovedData);
export const MoveChainReverted = EventEnvelope("schedule/MoveChainReverted", MoveChainRevertedData);
export const SeriesStarted = EventEnvelope("schedule/SeriesStarted", SeriesStartedData);
export const SeriesRevised = EventEnvelope("schedule/SeriesRevised", SeriesRevisedData);
export const OccurrenceRevised = EventEnvelope("schedule/OccurrenceRevised", OccurrenceRevisedData);
export const SeriesEnded = EventEnvelope("schedule/SeriesEnded", SeriesEndedData);
export const OccurrenceDone = EventEnvelope("schedule/OccurrenceDone", OccurrenceDoneData);
export const OccurrenceReopened = EventEnvelope(
  "schedule/OccurrenceReopened",
  OccurrenceReopenedData,
);
export const OccurrenceExcluded = EventEnvelope(
  "schedule/OccurrenceExcluded",
  OccurrenceExcludedData,
);
export const OccurrenceMoved = EventEnvelope("schedule/OccurrenceMoved", OccurrenceMovedData);
export const ListReordered = EventEnvelope("schedule/ListReordered", ListReorderedData);

/** The payload Schema of each event type of the schedule. */
export const SCHEDULE_DATA = {
  "schedule/ItemAdded": ItemAddedData,
  "schedule/SomedayAdded": SomedayAddedData,
  "schedule/ItemRevised": ItemRevisedData,
  "schedule/ItemAttached": ItemAttachedData,
  "schedule/ItemDetached": ItemDetachedData,
  "schedule/ItemTimeRecorded": ItemTimeRecordedData,
  "schedule/OccurrenceTimeRecorded": OccurrenceTimeRecordedData,
  "schedule/ItemDone": ItemDoneData,
  "schedule/ItemReopened": ItemReopenedData,
  "schedule/ItemDiscarded": ItemDiscardedData,
  "schedule/ItemMoved": ItemMovedData,
  "schedule/MoveChainReverted": MoveChainRevertedData,
  "schedule/SeriesStarted": SeriesStartedData,
  "schedule/SeriesRevised": SeriesRevisedData,
  "schedule/SeriesEnded": SeriesEndedData,
  "schedule/OccurrenceRevised": OccurrenceRevisedData,
  "schedule/OccurrenceDone": OccurrenceDoneData,
  "schedule/OccurrenceReopened": OccurrenceReopenedData,
  "schedule/OccurrenceExcluded": OccurrenceExcludedData,
  "schedule/OccurrenceMoved": OccurrenceMovedData,
  "schedule/ListReordered": ListReorderedData,
} as const;

export type ScheduleEventType = keyof typeof SCHEDULE_DATA;
type DataOf = { readonly [K in ScheduleEventType]: (typeof SCHEDULE_DATA)[K]["Type"] };
export type ScheduleSubjectKind = "plan-item" | "plan-series" | "plan-chain" | "plan-list";

/** An event a decision makes, before the journal gives it an id, a `seq` and a time. */
export type ScheduleEvent = {
  readonly [K in ScheduleEventType]: {
    readonly type: K;
    /** What the event is about: a plan item, a series, a chain (its root), or a list put in an order (its name). */
    readonly subject: {
      readonly kind: ScheduleSubjectKind;
      readonly id: string;
    };
    /** The calendar day the fact belongs to. */
    readonly occurredAt: string | undefined;
    readonly cause?: "change" | "correction";
    readonly data: DataOf[K];
  };
}[ScheduleEventType];
