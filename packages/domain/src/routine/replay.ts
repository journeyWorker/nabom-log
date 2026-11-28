import { Result, Schema } from "effect";
import type { JournalFact } from "../journal-fact.ts";
import { ROUTINE_DATA, type RoutineEvent, type RoutineEventType } from "./events.ts";
import { evolveRoutines } from "./evolve.ts";
import { EMPTY_ROUTINES, type RoutineWorld } from "./state.ts";

const isType = (type: string): type is RoutineEventType => Object.hasOwn(ROUTINE_DATA, type);

const subjectKindOf = (
  kind: string,
): "routine" | "routine-order" | "rest-period" | "sticker" | undefined =>
  kind === "routine" || kind === "routine-order" || kind === "rest-period" || kind === "sticker"
    ? kind
    : undefined;

const decodeAs = <K extends RoutineEventType>(
  type: K,
  fact: JournalFact,
): Result.Result<(typeof ROUTINE_DATA)[K]["Type"], string> =>
  Result.mapError(
    Schema.decodeResult(Schema.fromJsonString(ROUTINE_DATA[type]))(fact.payload),
    () => `the payload of ${type} does not read`,
  );

/** Reads a journal row back as the event it was; what it cannot read is a failure that names it, never skipped. */
export const decodeRoutineEvent = (fact: JournalFact): Result.Result<RoutineEvent, string> => {
  const { type } = fact;
  if (!isType(type)) return Result.fail(`the routines have no event ${type}`);
  const kind = subjectKindOf(fact.subjectKind);
  if (kind === undefined) return Result.fail(`${type} has the subject ${fact.subjectKind}`);
  if (fact.occurredAt === undefined) return Result.fail(`${type} has no day it belongs to`);
  const base = {
    subject: { kind, id: fact.subjectId },
    occurredAt: fact.occurredAt,
    ...(fact.cause === "change" || fact.cause === "correction" ? { cause: fact.cause } : {}),
  };
  switch (type) {
    case "routine/RoutineAdded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/RoutineRevised":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/RoutineArchived":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/RoutinesReordered":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/StickerPlaced":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/StickerRemoved":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/RestStarted":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/RestEnded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "routine/RestExtended":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
  }
};

/** The rows a journal of the routines makes when folded from its first event. */
export const replayRoutines = (
  facts: ReadonlyArray<JournalFact>,
): Result.Result<RoutineWorld, string> => {
  let world = EMPTY_ROUTINES;
  for (const fact of facts) {
    const event = decodeRoutineEvent(fact);
    if (Result.isFailure(event)) return Result.fail(event.failure);
    world = evolveRoutines(world, event.success);
  }
  return Result.succeed(world);
};
