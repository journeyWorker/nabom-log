import {
  Actual,
  Category,
  Day,
  ItemParent,
  KeptWhen,
  Memo,
  Outcome,
  Place,
  PlaceInput,
  Placement,
  PlanItemId,
  Timed,
  Title,
  When,
} from "@nabom/domain";
import { Schema } from "effect";

/**
 * A plan item as the calendar reads it. `when` is there only for a plan at a time or over several days (`placement.on` is
 * the first day and `when.to` the last: the plan is counted, and stuck with its sticker, on the last day); a plan with
 * none is all day. `actual` is there only for a plan that is done and was at a time: when it really was (`record-time`; it
 * starts as the planned time, which `when` keeps). `memo` is there only when there is a note. `place` is there only when it has one (a place is text, and the
 * city, county or district it is in when that is not where the person lives) and `outdoor` only when true. `early` is there only when true: an acorn, a plan done before
 * the day it was planned for or a to-do with no day that was done as it was put on today.
 * `movedTo` is the trace of a postponement (where it went); `movedFrom` says where it came from; `chainRootOn` is the
 * day the whole chain began on. `chainRoot` is the first plan of the chain, there only when this is not it: it is the key
 * a to-do hangs on this plan by (`parent`), and what a list of them is asked by (`where.parent`). `parent` is the plan or
 * event this to-do hangs on, there only for a to-do that hangs on one.
 */
export const PlanItem = Schema.Struct({
  id: PlanItemId,
  title: Title,
  category: Category,
  placement: Placement,
  when: Schema.optionalKey(KeptWhen),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(Place),
  outdoor: Schema.optionalKey(Schema.Literal(true)),
  outcome: Outcome,
  doneOn: Schema.optionalKey(Day),
  actual: Schema.optionalKey(Actual),
  early: Schema.optionalKey(Schema.Boolean),
  movedTo: Schema.optionalKey(Placement),
  movedFrom: Schema.optionalKey(Schema.Struct({ id: Schema.String, on: Schema.optionalKey(Day) })),
  chainRootOn: Schema.optionalKey(Day),
  chainRoot: Schema.optionalKey(Schema.String),
  parent: Schema.optionalKey(ItemParent),
});
export type PlanItem = typeof PlanItem.Type;

/** The id is made by the device that writes the item, so that a retry of the write is the same item. */
export const NewPlanItem = Schema.Struct({
  id: PlanItemId,
  title: Title,
  category: Schema.optionalKey(Category),
  placement: Placement,
  /** All day when left out. A plan on the someday list is always all day. */
  when: Schema.optionalKey(When),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceInput),
  outdoor: Schema.optionalKey(Schema.Boolean),
  /** The plan or event this to-do hangs on: only a to-do hangs, one level, at most fifty on one plan. */
  parent: Schema.optionalKey(ItemParent),
});
export type NewPlanItem = typeof NewPlanItem.Type;

/**
 * What can be changed after a plan item is written: its title, category, memo (`""` takes it off), time and the day it
 * is on. Done or not is not (`complete`, `reopen`), and a postponement is `move`: a change of the day here leaves no
 * trace. A new `placement` is a day (the someday list is a postponement) and needs `today`: a plan that is not done
 * and whose day is past keeps its day.
 */
export const PlanItemChange = Schema.Struct({
  id: PlanItemId,
  title: Schema.optionalKey(Title),
  category: Schema.optionalKey(Category),
  placement: Schema.optionalKey(Placement),
  when: Schema.optionalKey(When),
  memo: Schema.optionalKey(Memo),
  place: Schema.optionalKey(PlaceInput),
  outdoor: Schema.optionalKey(Schema.Boolean),
  today: Schema.optionalKey(Day),
});
export type PlanItemChange = typeof PlanItemChange.Type;

/**
 * `today` is the day the person pressed it, in their time zone: the server dates the done from it and from the plan.
 * A plan on the someday list is done today as a new plan (put on today and done in one write, a bonus that was never in
 * the day's plan): `newId` is the id it is made with, made by the device so that a retry is the same plan. The answer is that plan.
 */
export const CompletePlanItem = Schema.Struct({
  id: PlanItemId,
  today: Day,
  newId: Schema.optionalKey(PlanItemId),
});
export type CompletePlanItem = typeof CompletePlanItem.Type;

/**
 * The time a plan that is done really took, on the day it was done: `start` and `end` as `HH:MM`, the end after the start.
 * Only a plan at a time has one, and the time it was planned at is not changed (`when` stays; `actual` is beside it).
 */
export const RecordTime = Schema.Struct({
  id: PlanItemId,
  start: Actual.fields.start,
  end: Actual.fields.end,
});
export type RecordTime = typeof RecordTime.Type;

export const PlanItemRef = Schema.Struct({ id: PlanItemId });
export type PlanItemRef = typeof PlanItemRef.Type;

/**
 * Hang a to-do on a plan or an event (or on another: it is moved). `parent.kind: item` names any plan of the parent's
 * chain: the to-do follows the plan when it is postponed. An occurrence of a repeat is `parent.kind: occurrence`.
 */
export const AttachPlanItem = Schema.Struct({ id: PlanItemId, parent: ItemParent });
export type AttachPlanItem = typeof AttachPlanItem.Type;

/**
 * Postpone, or promote a someday item to a day (at a time, when `when` is given). The destination is the person's; `newId`
 * is the id of the item that is made there (made by the device, so a retry is the same item); `today` is the day it was pressed.
 */
export const MovePlanItem = Schema.Struct({
  id: PlanItemId,
  newId: PlanItemId,
  to: Placement,
  /** The time on that day, when the destination is a day: a to-do put on a day, or a plan postponed, is made at it. */
  when: Schema.optionalKey(Timed),
  today: Day,
});
export type MovePlanItem = typeof MovePlanItem.Type;

/** Give a whole postponement chain back. `correction`: the person pressed undo at once, which is a correction, not a change of mind. */
export const RevertMove = Schema.Struct({
  id: PlanItemId,
  correction: Schema.optionalKey(Schema.Boolean),
});
export type RevertMove = typeof RevertMove.Type;
