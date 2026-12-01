import { Result, Schema } from "effect";
import type { ScheduleEvent } from "./events.ts";
import { SCHEDULE_DATA, type ScheduleEventType, type ScheduleSubjectKind } from "./events.ts";
import { evolve } from "./evolve.ts";
import type { JournalFact } from "../journal-fact.ts";
import { EMPTY_WORLD, type World } from "./state.ts";

const isType = (type: string): type is ScheduleEventType => Object.hasOwn(SCHEDULE_DATA, type);

const subjectKindOf = (kind: string): ScheduleSubjectKind | undefined =>
  kind === "plan-item" || kind === "plan-series" || kind === "plan-chain" || kind === "plan-list"
    ? kind
    : undefined;

const decodeAs = <K extends ScheduleEventType>(
  type: K,
  fact: JournalFact,
): Result.Result<(typeof SCHEDULE_DATA)[K]["Type"], string> =>
  Result.mapError(
    Schema.decodeResult(Schema.fromJsonString(SCHEDULE_DATA[type]))(fact.payload),
    () => `the payload of ${type} does not read`,
  );

/**
 * Reads a journal row back as the event it was. A type this plugin does not know, a subject it did not write or a
 * payload that does not read is a failure that names it: a fold never skips what it cannot read (ADR 0004 decision 8).
 */
export const decodeEvent = (fact: JournalFact): Result.Result<ScheduleEvent, string> => {
  const { type } = fact;
  if (!isType(type)) return Result.fail(`the schedule has no event ${type}`);
  const kind = subjectKindOf(fact.subjectKind);
  if (kind === undefined) return Result.fail(`${type} has the subject ${fact.subjectKind}`);
  const base = {
    subject: { kind, id: fact.subjectId },
    occurredAt: fact.occurredAt,
    ...(fact.cause === "change" || fact.cause === "correction" ? { cause: fact.cause } : {}),
  };
  switch (type) {
    case "schedule/ItemAdded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/SomedayAdded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemRevised":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemAttached":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemDetached":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemTimeRecorded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/OccurrenceTimeRecorded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemDone":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemReopened":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemDiscarded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ItemMoved":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/MoveChainReverted":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/SeriesStarted":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/SeriesRevised":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/OccurrenceRevised":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/SeriesEnded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/OccurrenceDone":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/OccurrenceReopened":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/OccurrenceExcluded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/OccurrenceMoved":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "schedule/ListReordered":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
  }
};

/** The rows a journal makes when folded from its first event: what the projection must equal (ADR 0004 decision 7). */
export const replay = (facts: ReadonlyArray<JournalFact>): Result.Result<World, string> => {
  let world = EMPTY_WORLD;
  for (const fact of facts) {
    const event = decodeEvent(fact);
    if (Result.isFailure(event)) return Result.fail(event.failure);
    world = evolve(world, event.success);
  }
  return Result.succeed(world);
};
