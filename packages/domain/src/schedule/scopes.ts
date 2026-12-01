import { Result } from "effect";
import { monthOfDay, monthsBetween } from "../calendar.ts";
import type { ScheduleEvent } from "./events.ts";
import type { JournalFact } from "../journal-fact.ts";
import { listOf } from "./list-order.ts";
import { decodeEvent } from "./replay.ts";
import { type ItemParent, type Placement, parentKey, parentOfKey } from "./values.ts";

/** The range of the calendar a month's plan items are read by: `schedule:month:2026-11`. */
export const monthScope = (day: string): string => `schedule:month:${monthOfDay(day)}`;

/** The range of the someday list, and of the repeats (which change every month from their start). */
export const SOMEDAY_SCOPE = "schedule:someday";
export const SERIES_SCOPE = "schedule:series";
/** The range of the to-dos that hang on one plan (`schedule:children:<parent key>`): what a list of them is read by. */
export const childrenScope = (parent: ItemParent): string =>
  `schedule:children:${parentKey(parent)}`;
/** The range of the days that are coming: their order (D100), which is no month's. */
export const UPCOMING_SCOPE = "schedule:upcoming";

/** The range a list's order is read by: its day's month, the someday list, the to-dos of its plan, or the days coming. */
const listScopes = (name: string): ReadonlyArray<string> => {
  const list = listOf(name);
  if (list === undefined) return [];
  switch (list.kind) {
    case "day":
      return [monthScope(list.day)];
    case "someday":
      return [SOMEDAY_SCOPE];
    case "children":
      return [childrenScope(parentOfKey(list.key))];
    case "upcoming":
      return [UPCOMING_SCOPE];
  }
};

/** The ranges of every month a plan touches, from the day it is on through its last day. */
const daysScopes = (on: string, to: string | undefined): ReadonlyArray<string> =>
  to === undefined || to <= on
    ? [monthScope(on)]
    : monthsBetween(monthOfDay(on), monthOfDay(to)).map((month) => `schedule:month:${month}`);

/** The ranges of a to-do that is on a day (through `to`), or on the someday list when it has none. */
const placementOfDay = (on: string | undefined, to: string | undefined): ReadonlyArray<string> =>
  on === undefined ? [SOMEDAY_SCOPE] : daysScopes(on, to);

const placementScopes = (placement: Placement, to?: string): ReadonlyArray<string> =>
  placement.kind === "date" ? daysScopes(placement.on, to) : [SOMEDAY_SCOPE];

/** The last day of a plan after a revision: what it was made, else where it was. */
const revisedEnd = (data: {
  readonly on?: string | undefined;
  readonly to?: string | undefined;
  readonly newOn?: string | undefined;
  readonly when?: { readonly kind: string; readonly to?: string } | undefined;
}): string | undefined =>
  data.when === undefined
    ? (data.to ?? data.newOn ?? data.on)
    : data.when.kind === "span"
      ? data.when.to
      : (data.newOn ?? data.on);

const touched = (event: ScheduleEvent): ReadonlyArray<string> => {
  switch (event.type) {
    case "schedule/ItemAdded":
      return [
        ...daysScopes(
          event.data.on,
          event.data.when?.kind === "span" ? event.data.when.to : undefined,
        ),
        ...(event.data.parent === undefined ? [] : [childrenScope(event.data.parent)]),
      ];
    case "schedule/ItemReopened":
      return event.data.on === undefined
        ? [SOMEDAY_SCOPE]
        : daysScopes(event.data.on, event.data.to);
    case "schedule/ItemTimeRecorded":
      return daysScopes(event.data.on, event.data.to);
    case "schedule/OccurrenceTimeRecorded":
      return [monthScope(event.data.originalDate)];
    case "schedule/ItemAttached":
      return [...placementOfDay(event.data.on, event.data.to), childrenScope(event.data.parent)];
    case "schedule/ItemDetached":
      return [...placementOfDay(event.data.on, event.data.to), childrenScope(event.data.was)];
    case "schedule/SomedayAdded":
      return [
        SOMEDAY_SCOPE,
        ...(event.data.parent === undefined ? [] : [childrenScope(event.data.parent)]),
      ];
    case "schedule/ItemRevised": {
      const { on } = event.data;
      if (on === undefined) return [SOMEDAY_SCOPE];
      return [
        ...daysScopes(on, event.data.to),
        ...(event.data.newOn === undefined && event.data.when === undefined
          ? []
          : daysScopes(event.data.newOn ?? on, revisedEnd(event.data))),
      ];
    }
    case "schedule/ItemDiscarded":
      return event.data.on === undefined
        ? [SOMEDAY_SCOPE]
        : daysScopes(event.data.on, event.data.to);
    case "schedule/ItemDone":
      return event.data.on === undefined
        ? [
            SOMEDAY_SCOPE,
            ...(event.data.tickedOn === undefined ? [] : [monthScope(event.data.tickedOn)]),
          ]
        : [
            ...daysScopes(event.data.on, event.data.to),
            ...(event.data.doneOn === undefined ? [] : [monthScope(event.data.doneOn)]),
          ];
    case "schedule/ItemMoved":
      return [
        ...placementScopes(event.data.from, event.data.fromTo),
        ...placementScopes(event.data.to, event.data.toTo),
      ];
    case "schedule/MoveChainReverted":
      return [
        ...placementScopes(event.data.rootPlacement, event.data.rootTo),
        ...event.data.removed.flatMap((gone) => placementScopes(gone.placement, gone.to)),
      ];
    case "schedule/SeriesStarted":
    case "schedule/SeriesRevised":
    case "schedule/SeriesEnded":
      return [SERIES_SCOPE];
    case "schedule/OccurrenceRevised":
      return [monthScope(event.data.originalDate)];
    case "schedule/OccurrenceDone":
      return [monthScope(event.data.originalDate), monthScope(event.data.doneOn)];
    case "schedule/OccurrenceReopened":
    case "schedule/OccurrenceExcluded":
      return [monthScope(event.data.originalDate)];
    case "schedule/OccurrenceMoved":
      return [monthScope(event.data.originalDate), ...placementScopes(event.data.to)];
    case "schedule/ListReordered":
      return listScopes(event.subject.id);
  }
};

/** The ranges of the calendar an event changes, sorted, each once. */
export const eventScopes = (event: ScheduleEvent): ReadonlyArray<string> =>
  [
    ...new Set([
      ...touched(event),
      ...(event.occurredAt === undefined ? [] : [monthScope(event.occurredAt)]),
    ]),
  ].sort();

/** The ranges a journal row of the schedule changes; a row this plugin cannot read is a failure that says so. */
export const scheduleScopes = (fact: JournalFact): Result.Result<ReadonlyArray<string>, string> =>
  Result.map(decodeEvent(fact), eventScopes);
