/**
 * The schedule plugin as the mock server runs it: the server's own rules. A write is a `Command` that
 * `@nabom/domain`'s `decide` accepts or refuses, its events are folded by `evolve` and name the ranges of the calendar
 * they touch (`eventScopes`); the answers are the views of `packages/application/src/schedule/views.ts`. Nothing of
 * the rules is written twice.
 */
import {
  type Occurrence,
  type PlanItem,
  type PlanSeries,
  PlanItemConflict,
  PlanItemNotFound,
  PlanSeriesConflict,
  PlanSeriesNotFound,
  failureParts,
  type FailureParts,
  ORDER_REFUSAL_MESSAGES,
} from "@nabom/contract";
import { Data } from "effect";
import {
  decide,
  eventScopes,
  evolve,
  isBonus,
  overrideKey,
  spanDays,
  todayIn,
  type Command,
  type OccurrenceView,
  type OverrideState,
  type PlanItemState,
  type Refusal,
  type SeriesState,
  type World,
} from "@nabom/domain";
import type { MockState } from "./types.ts";

/** A write the mock refuses with the failure the server would answer. */
export class Failed extends Data.TaggedError("Failed")<{
  readonly message: string;
  readonly parts: FailureParts;
}> {
  constructor(parts: FailureParts) {
    super({ message: parts.message, parts });
  }
}

/** The failure of a refusal. One table: the words are the same for items and repeats. */
const refusalParts = (reason: Refusal, id: string): FailureParts => {
  switch (reason) {
    case "exists":
      return failureParts(
        new PlanItemConflict({ message: `a plan item ${id} is already written`, reason: "exists" }),
      );
    case "missing":
      return failureParts(new PlanItemNotFound({ message: `you have no plan item ${id}` }));
    case "series-exists":
      return failureParts(new PlanSeriesConflict({ message: `a repeat ${id} is already written` }));
    case "series-missing":
      return failureParts(
        new PlanSeriesNotFound({ message: `you have no repeat ${id} that makes this day` }),
      );
    case "blank-title":
      return {
        code: "INPUT_INVALID",
        message: "the title is blank: write one to a hundred characters",
        field: "/title",
      };
    case "nothing-to-change":
      return {
        code: "INPUT_INVALID",
        message: "a change names a title or a category",
        field: "/title",
      };
    case "same-day":
      return {
        code: "INPUT_INVALID",
        message: "the same day is not a postponement",
        field: "/to",
      };
    case "past-day":
      return { code: "INPUT_INVALID", message: "a past day cannot be chosen", field: "/to" };
    case "bad-target":
      return {
        code: "INPUT_INVALID",
        message: "a someday plan goes to a day, not to someday again",
        field: "/to",
      };
    case "bad-time":
      return {
        code: "INPUT_INVALID",
        message: "a time that ends ends after it starts",
        field: "/when/end",
      };
    case "bad-span":
      return {
        code: "INPUT_INVALID",
        message: "a plan over several days ends after the day it is on",
        field: "/when/to",
      };
    case "someday-when":
      return {
        code: "INPUT_INVALID",
        message: "a plan on the someday list has no day or time: put it on a day first",
        field: "/when",
      };
    case "bad-rule":
    case "bad-until":
      return {
        code: "INPUT_INVALID",
        message: "the repeat rule is not one the app reads",
        field: "/rrule",
      };
    case "bad-scope":
      return {
        code: "INPUT_INVALID",
        message: "a change from an occurrence on names the occurrence: from",
        field: "/from",
      };
    case "repeat-span":
      return {
        code: "INPUT_INVALID",
        message: "a plan over several days does not repeat",
        field: "/id",
      };
    case "no-today":
      return {
        code: "INPUT_INVALID",
        message: "a change of the day names today, the day it was pressed",
        field: "/today",
      };
    case "date-locked":
      return failureParts(
        new PlanItemConflict({
          message: "a plan that is not done and whose day is past keeps its day: postpone it",
          reason: "date-locked",
        }),
      );
    case "someday-kind":
      return {
        code: "INPUT_INVALID",
        message:
          "only a to-do has no day: an appointment, an important or fixed plan, or an event has a day first",
        field: "/category",
      };
    case "bad-actual":
      return {
        code: "INPUT_INVALID",
        message: "the time it really took ends after it starts, on the same day",
        field: "/end",
      };
    case "no-actual-time":
      return {
        code: "INPUT_INVALID",
        message:
          "only a plan at a time has a time it really took: an all-day plan, one over several days and a to-do with no day have none",
        field: "/id",
      };
    case "not-done":
      return {
        code: "INPUT_INVALID",
        message: "the time it really took is written for what is done: check it first",
        field: "/id",
      };
    case "bad-parent":
      return {
        code: "INPUT_INVALID",
        message:
          "a to-do hangs on a plan or an event, one level down, and never on itself: a plan or an event cannot hang on anything",
        field: "/parent",
      };
    case "parent-missing":
      return {
        code: "INPUT_INVALID",
        message:
          "the plan it should hang on is not there: it was discarded, or the repeat does not make that day",
        field: "/parent",
      };
    case "too-many-children":
      return {
        code: "INPUT_INVALID",
        message: "a plan has at most fifty to-dos hanging on it",
        field: "/parent",
      };
    case "has-children":
      return {
        code: "INPUT_INVALID",
        message: "a plan with to-dos hanging on it cannot become a to-do: let them go first",
        field: "/category",
      };
    case "moved":
      return failureParts(
        new PlanItemConflict({
          message: "this was already moved on: its end is where it goes on",
          reason: "moved",
        }),
      );
    case "done":
      return failureParts(
        new PlanItemConflict({ message: "this is already done", reason: "done" }),
      );
    case "not-moved":
      return failureParts(
        new PlanItemConflict({ message: "this was not postponed", reason: "not-moved" }),
      );
    case "chain-done":
      return failureParts(
        new PlanItemConflict({
          message: "the end of the chain is already done, so the postponement stays",
          reason: "chain-done",
        }),
      );
    case "chain-ended":
      return failureParts(
        new PlanItemConflict({
          message: "the repeat no longer makes that day, so the postponement cannot be given back",
          reason: "chain-ended",
        }),
      );
    case "order-repeats":
    case "order-too-long":
      return { code: "INPUT_INVALID", message: ORDER_REFUSAL_MESSAGES[reason], field: "/order" };
  }
};

const worldOf = (state: MockState): World => ({
  items: new Map(state.items.map((item) => [item.id, item])),
  series: new Map(state.series.map((series) => [series.id, series])),
  overrides: new Map(state.overrides.map((o) => [overrideKey(o.seriesId, o.originalDate), o])),
  orders: new Map(state.orders.map((each) => [each.list, each.order])),
});

/** An occurrence nothing was recorded on has no stored row. */
const isBare = (o: OverrideState): boolean =>
  o.outcome === undefined &&
  o.doneOn === undefined &&
  o.excluded !== true &&
  o.movedTo === undefined;

/**
 * The zones of the world span UTC-12 to UTC+14, so a device that tells the truth is within a day of the server's
 * UTC day; anything else is a wrong clock (ADR 0005 decision 3).
 */
const checkToday = (today: string): void => {
  if (Math.abs(spanDays(todayIn("UTC", Date.now()), today)) > 1)
    throw new Failed({
      code: "INPUT_INVALID",
      message: "today is more than a day from the server's day: check the clock of the device",
      field: "/today",
      hint: "set the date and time of the device to automatic and send again",
    });
};

export interface Written {
  readonly world: World;
  readonly scopes: ReadonlyArray<string>;
}

/** One command: the rule decides, the events are folded over the rows, the rows are kept; the ranges they touch. */
export const run = (state: MockState, command: Command, subject: string): Written => {
  if ("today" in command && command.today !== undefined) checkToday(command.today);
  const before = worldOf(state);
  const decision = decide(before, command);
  if (decision.refused) throw new Failed(refusalParts(decision.refusal, subject));
  let world = before;
  const scopes = new Set<string>();
  for (const event of decision.events) {
    world = evolve(world, event);
    for (const scope of eventScopes(event)) scopes.add(scope);
  }
  state.items = [...world.items.values()];
  state.series = [...world.series.values()];
  state.overrides = [...world.overrides.values()].filter((o) => !isBare(o));
  state.orders = [...world.orders].map(([list, order]) => ({ list, order }));
  state.head += decision.events.length;
  return { world, scopes: [...scopes].sort() };
};

/** The item as the calendar reads it: its trace, its source, and `early` when it was done before its day. */
export const itemView = (item: PlanItemState): PlanItem => ({
  id: item.id,
  title: item.title,
  category: item.category,
  placement: item.placement,
  ...(item.when === undefined ? {} : { when: item.when }),
  ...(item.memo === undefined ? {} : { memo: item.memo }),
  ...(item.place === undefined ? {} : { place: item.place }),
  ...(item.outdoor === undefined ? {} : { outdoor: item.outdoor }),
  outcome: item.outcome,
  ...(item.doneOn === undefined ? {} : { doneOn: item.doneOn }),
  ...(item.actual === undefined ? {} : { actual: item.actual }),
  ...(isBonus(item) ? { early: true } : {}),
  ...(item.movedTo === undefined ? {} : { movedTo: item.movedTo }),
  ...(item.movedFrom === undefined ? {} : { movedFrom: item.movedFrom }),
  ...(item.chainRootOn === undefined ? {} : { chainRootOn: item.chainRootOn }),
  ...(item.chainRoot === item.id ? {} : { chainRoot: item.chainRoot }),
  ...(item.parent === undefined ? {} : { parent: item.parent }),
});

export const seriesView = (series: SeriesState): PlanSeries => ({
  id: series.id,
  title: series.title,
  category: series.category,
  rrule: series.rrule,
  start: series.start,
  ...(series.until === undefined ? {} : { until: series.until }),
  ...(series.when === undefined ? {} : { when: series.when }),
  ...(series.memo === undefined ? {} : { memo: series.memo }),
  ...(series.place === undefined ? {} : { place: series.place }),
  ...(series.outdoor === undefined ? {} : { outdoor: series.outdoor }),
  ...(series.later === undefined || series.later.length === 0 ? {} : { later: series.later }),
});

export const occurrenceView = ({
  series,
  originalDate,
  override,
  face,
}: OccurrenceView): Occurrence => {
  const doneOn = override?.outcome === "done" ? override.doneOn : undefined;
  return {
    seriesId: series.id,
    originalDate,
    title: face.title,
    category: face.category,
    rrule: face.rrule,
    ...(face.when === undefined ? {} : { when: face.when }),
    ...(face.memo === undefined ? {} : { memo: face.memo }),
    ...(face.place === undefined ? {} : { place: face.place }),
    ...(face.outdoor === undefined ? {} : { outdoor: face.outdoor }),
    outcome: override?.outcome ?? "open",
    ...(doneOn === undefined ? {} : { doneOn }),
    ...(override?.outcome === "done" && override.actual !== undefined
      ? { actual: override.actual }
      : {}),
    ...(doneOn !== undefined && doneOn < originalDate ? { early: true } : {}),
    ...(override?.movedTo === undefined ? {} : { movedTo: override.movedTo }),
  };
};
