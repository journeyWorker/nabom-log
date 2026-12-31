import {
  Actual,
  Category,
  Day,
  DayTime,
  ListName,
  Memo,
  Outcome,
  Place,
  PlaceInput,
  Placement,
  PlanItemId,
  Rrule,
  SeriesId,
  SeriesSegment,
  Timed,
  Title,
} from "@nabom/domain";
import { definePort, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import {
  PlanItemConflict,
  PlanItemNotFound,
  PlanSeriesConflict,
  PlanSeriesNotFound,
} from "./errors.ts";
import { QueryInvalid } from "./failures.ts";
import { ListOrder, ReorderList } from "./list-order.ts";
import { AUTH_ERRORS, KEY_ERRORS, WRITE_AUTH_ERRORS } from "./operation-errors.ts";

import {
  AttachPlanItem,
  CompletePlanItem,
  MovePlanItem,
  NewPlanItem,
  PlanItem,
  PlanItemChange,
  PlanItemRef,
  RecordTime,
  RevertMove,
} from "./schedule-items.ts";

/**
 * A repeat. Its occurrences are not stored: they are expanded from `rrule` (an iCalendar RRULE, RFC 5545: the day the
 * repeat starts from is its first occurrence). `later` are the stretches that were changed from a day on, each with its
 * own words, rule, time and memo; an occurrence is what the stretch it falls in says. `until` is the last day it makes
 * occurrences on, once it is ended.
 */
export const PlanSeries = Schema.Struct({
  id: SeriesId,
  title: Title,
  category: Category,
  rrule: Rrule,
  start: Day,
  until: Schema.optionalKey(Day),
  when: Schema.optionalKey(Timed),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
  later: Schema.optionalKey(Schema.Array(SeriesSegment)),
});
export type PlanSeries = typeof PlanSeries.Type;

export const NewPlanSeries = Schema.Struct({
  id: SeriesId,
  title: Title,
  category: Schema.optionalKey(Category),
  rrule: Rrule,
  start: Day,
  /** All day when left out. A repeat does not span days. */
  when: Schema.optionalKey(DayTime),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceInput),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
export type NewPlanSeries = typeof NewPlanSeries.Type;

/**
 * Change a repeat for `all` of it (every occurrence; what was recorded on the past ones stays) or `following`: from the
 * occurrence on `from` (the days before it stay as they were). `allDay` takes the time off, `""` the memo.
 */
export const PlanSeriesChange = Schema.Struct({
  id: SeriesId,
  scope: Schema.Literals(["all", "following"]),
  from: Schema.optionalKey(Day),
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  rrule: Schema.optionalKey(Rrule),
  when: Schema.optionalKey(DayTime),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceInput),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
export type PlanSeriesChange = typeof PlanSeriesChange.Type;

/**
 * Delete a repeat: `following` (the default) ends it before `from` (today when it is not given), `all` before it began.
 * What was done or moved on the days it no longer makes is kept, in every scope.
 */
export const EndPlanSeries = Schema.Struct({
  id: SeriesId,
  today: Day,
  scope: Schema.optionalKey(Schema.Literals(["all", "following"])),
  from: Schema.optionalKey(Day),
});
export type EndPlanSeries = typeof EndPlanSeries.Type;

/**
 * Make a plan that is on one day repeat: it becomes the first occurrence of a new repeat of `seriesId` (its words, time
 * and memo carry over, and what was done stays done on it). A plan that was postponed, or over several days, does not.
 */
export const RepeatPlanItem = Schema.Struct({ id: PlanItemId, seriesId: SeriesId, rrule: Rrule });
export type RepeatPlanItem = typeof RepeatPlanItem.Type;

export const ExpandInput = Schema.Struct({ from: Day, to: Day });
export type ExpandInput = typeof ExpandInput.Type;

/** One occurrence of a repeat with what was recorded on it. The key is the day the rule made it. */
export const Occurrence = Schema.Struct({
  seriesId: SeriesId,
  originalDate: Day,
  title: Title,
  category: Category,
  /** The rule of the stretch the occurrence falls in. */
  rrule: Rrule,
  when: Schema.optionalKey(Timed),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
  outcome: Outcome,
  doneOn: Schema.optionalKey(Day),
  actual: Schema.optionalKey(Actual),
  early: Schema.optionalKey(Schema.Boolean),
  movedTo: Schema.optionalKey(Placement),
});
export type Occurrence = typeof Occurrence.Type;

/** Change one occurrence on its own (`this one only`): its words, its time (`allDay` takes it off), its memo (`""`). */
export const OccurrenceChange = Schema.Struct({
  seriesId: SeriesId,
  date: Day,
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  when: Schema.optionalKey(DayTime),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceInput),
  outdoor: Schema.optionalKey(Schema.Boolean),
});
export type OccurrenceChange = typeof OccurrenceChange.Type;

export const OccurrenceRef = Schema.Struct({ seriesId: SeriesId, date: Day });
/** The time one occurrence really took (`RecordTime` for a day of a repeat). */
export const RecordOccurrenceTime = Schema.Struct({
  seriesId: SeriesId,
  date: Day,
  start: Actual.fields.start,
  end: Actual.fields.end,
});
export type RecordOccurrenceTime = typeof RecordOccurrenceTime.Type;
export type OccurrenceRef = typeof OccurrenceRef.Type;
export const CompleteOccurrence = Schema.Struct({ seriesId: SeriesId, date: Day, today: Day });
export type CompleteOccurrence = typeof CompleteOccurrence.Type;
export const MoveOccurrence = Schema.Struct({
  seriesId: SeriesId,
  date: Day,
  newId: PlanItemId,
  to: Placement,
  today: Day,
});
export type MoveOccurrence = typeof MoveOccurrence.Type;
export const RevertOccurrenceMove = Schema.Struct({
  seriesId: SeriesId,
  date: Day,
  correction: Schema.optionalKey(Schema.Boolean),
});
export type RevertOccurrenceMove = typeof RevertOccurrenceMove.Type;

const write = {
  effect: "write",
  schemaVersion: "1.0",
  idempotency: "replay-safe",
  key: "required",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
} as const;

const read = {
  effect: "read",
  schemaVersion: "1.0",
  idempotency: "none",
  key: "none",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
} as const;

/** Every write of the schedule may end in any of these: the rules refuse in the same words for items and repeats. */
const scheduleWrite = [
  ...WRITE_AUTH_ERRORS,
  ...KEY_ERRORS,
  PlanItemConflict,
  PlanItemNotFound,
  PlanSeriesConflict,
  PlanSeriesNotFound,
  StoreFailed,
] as const;

/**
 * The `schedule` plugin's port: plan items (one day, or the someday list), their postponement chains, repeats
 * and the occurrences they make, read by month with `QUERY`. Every write is a fact in the person's journal, and the
 * rules (a postponement leaves a trace, a chain is given back whole, an ended repeat keeps what was done) are the
 * server's.
 */
export const ScheduleSpec = definePort("schedule/Schedule", {
  version: 1,
  stability: "alpha",
  suite: "schedule/Schedule@1",
  collections: {
    "plan-items": {
      id: PlanItemId,
      item: PlanItem,
      query: {
        where: {
          on: { type: "date", operators: ["$eq", "$ne", "$lt", "$lte", "$gt", "$gte", "$in"] },
          placement: { type: "string", operators: ["$eq", "$ne", "$in"] },
          moved: { type: "boolean", operators: ["$eq"] },
          outcome: { type: "string", operators: ["$eq", "$ne", "$in"] },
          doneOn: {
            type: "date",
            operators: ["$eq", "$ne", "$lt", "$lte", "$gt", "$gte", "$in", "$exists"],
          },
          category: { type: "string", operators: ["$eq", "$ne", "$in"] },
          // the last day of a plan: its `on`, or `when.to` for a plan over several days. A month's bands are the plans
          // with `on <= the month's last day` and `endOn >= its first day`.
          endOn: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte"] },
          // the key of the plan a to-do hangs on (`chainRoot`, or `<seriesId>/<day>`): `$exists: false` is a to-do on no plan
          parent: { type: "string", operators: ["$eq", "$ne", "$in", "$exists"] },
        },
        sort: ["on"],
        include: [],
        maxLimit: 200,
      },
      operations: {
        list: {
          ...read,
          summary: "List your plan items, with conditions",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          surfaces: ["http", "cli", "mcp"],
          examples: [
            'nabom plan-item list --filter \'{"on":{"$gte":"2026-11-01","$lte":"2026-11-30"}}\' --json',
          ],
        },
        create: {
          ...write,
          summary:
            "Write a plan item on a day (all day, at a time, or over several days), or on the someday list; a to-do may hang on a plan or an event",
          input: NewPlanItem,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        update: {
          ...write,
          summary:
            "Change the title, category, day, time, memo, place or outdoor mark of a plan item",
          input: PlanItemChange,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        delete: {
          ...write,
          effect: "destructive",
          summary: "Discard a plan item: it leaves the calendar and stays in the journal",
          input: PlanItemRef,
          output: PlanItemRef,
          errors: scheduleWrite,
          examples: [],
        },
        complete: {
          ...write,
          on: "item",
          summary:
            "Mark a plan item done; a plan for a later day is done early, dated today; a to-do on the someday list is done where it is and stays on the list with no day",
          input: CompletePlanItem,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        reopen: {
          ...write,
          on: "item",
          summary: "Mark a done plan item not done again",
          input: PlanItemRef,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        move: {
          ...write,
          on: "item",
          summary:
            "Postpone a plan item to a day or to someday, or promote a someday item to a day, at a time if one is given: it stays with a trace, a new item is made",
          input: MovePlanItem,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        "revert-move": {
          ...write,
          on: "item",
          summary: "Give a postponement chain back whole; only while its end is not done",
          input: RevertMove,
          output: PlanItemRef,
          errors: scheduleWrite,
          examples: [],
        },
        "record-time": {
          ...write,
          on: "item",
          summary:
            "Write the time a plan that is done really took, on its day; the time it was planned at stays, and the numbers do not read it",
          input: RecordTime,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        attach: {
          ...write,
          on: "item",
          summary:
            "Hang a to-do on a plan or an event (one level, at most fifty on one plan); another parent moves it",
          input: AttachPlanItem,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        detach: {
          ...write,
          on: "item",
          summary: "Let a to-do go of the plan it hangs on: it stays, where it is",
          input: PlanItemRef,
          output: PlanItem,
          errors: scheduleWrite,
          examples: [],
        },
        repeat: {
          ...write,
          on: "item",
          summary:
            "Make a plan on one day repeat: it becomes the first occurrence of a new repeat, its words, time and memo carried over",
          input: RepeatPlanItem,
          output: PlanSeries,
          errors: scheduleWrite,
          examples: [],
        },
      },
    },
    "plan-series": {
      id: SeriesId,
      item: PlanSeries,
      query: {
        where: { start: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte"] } },
        sort: ["start"],
        include: [],
        maxLimit: 100,
      },
      operations: {
        list: {
          ...read,
          summary: "List your repeats",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        create: {
          ...write,
          summary: "Write a repeat: an RRULE from its first day, with a time, a memo and a place",
          input: NewPlanSeries,
          output: PlanSeries,
          errors: scheduleWrite,
          examples: [],
        },
        update: {
          ...write,
          summary:
            "Change a repeat for all of it or from one occurrence on; what was recorded on the days before stays",
          input: PlanSeriesChange,
          output: PlanSeries,
          errors: scheduleWrite,
          examples: [],
        },
        delete: {
          ...write,
          effect: "destructive",
          summary:
            "Delete a repeat from a day on (or all of it); the past stays, and so does what is done or moved on the days it no longer makes",
          input: EndPlanSeries,
          output: PlanSeries,
          errors: scheduleWrite,
          examples: [],
        },
        expand: {
          ...read,
          summary:
            "The occurrences the repeats make between two days, with what was recorded on them",
          input: ExpandInput,
          output: Schema.Struct({
            items: Schema.Array(Occurrence),
            nextCursor: Schema.optionalKey(Schema.String),
          }),
          errors: [...AUTH_ERRORS, InputInvalid, StoreFailed],
          examples: [],
        },
      },
    },
    occurrences: {
      id: Day,
      item: Occurrence,
      path: {
        collection: "/v1/plan-series/{seriesId}/occurrences",
        item: "/v1/plan-series/{seriesId}/occurrences/{date}",
      },
      operations: {
        complete: {
          ...write,
          on: "item",
          summary: "Mark one occurrence done",
          input: CompleteOccurrence,
          output: Occurrence,
          errors: scheduleWrite,
          examples: [],
        },
        reopen: {
          ...write,
          on: "item",
          summary: "Mark one done occurrence not done again",
          input: OccurrenceRef,
          output: Occurrence,
          errors: scheduleWrite,
          examples: [],
        },
        update: {
          ...write,
          on: "item",
          summary: "Change one occurrence on its own: its words, its time, its memo, its place",
          input: OccurrenceChange,
          output: Occurrence,
          errors: scheduleWrite,
          examples: [],
        },
        exclude: {
          ...write,
          effect: "destructive",
          on: "item",
          summary: "Delete one occurrence only; the repeat and the other days stay",
          input: OccurrenceRef,
          output: OccurrenceRef,
          errors: scheduleWrite,
          examples: [],
        },
        "record-time": {
          ...write,
          on: "item",
          summary: "Write the time one occurrence that is done really took; the planned time stays",
          input: RecordOccurrenceTime,
          output: Occurrence,
          errors: scheduleWrite,
          examples: [],
        },
        move: {
          ...write,
          on: "item",
          summary: "Postpone one occurrence: it keeps a trace and a single plan item is made",
          input: MoveOccurrence,
          output: Occurrence,
          errors: scheduleWrite,
          examples: [],
        },
        "revert-move": {
          ...write,
          on: "item",
          summary: "Give a postponed occurrence back whole; only while the chain's end is not done",
          input: RevertOccurrenceMove,
          output: Occurrence,
          errors: scheduleWrite,
          examples: [],
        },
      },
    },
    "list-orders": {
      id: ListName,
      item: ListOrder,
      query: {
        where: {
          list: { type: "string", operators: ["$eq", "$in"] },
          // the day of a day's list (`day:<day>`): a month's orders are the ones `on` its days; other lists have none
          on: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte", "$in"] },
        },
        sort: ["list"],
        include: [],
        maxLimit: 200,
      },
      operations: {
        list: {
          ...read,
          summary:
            "List the orders of your lists: a day's (day:<day>), someday, the to-dos of a plan (children:<key>), upcoming",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [
            'nabom list-order list --filter \'{"list":{"$in":["someday","day:2026-12-01"]}}\' --json',
          ],
        },
        reorder: {
          ...write,
          summary:
            "Put a list in this order, whole; the rows it leaves out stand after them, a name of no row is passed over",
          input: ReorderList,
          output: ListOrder,
          errors: scheduleWrite,
          examples: [],
        },
      },
    },
  },
});
