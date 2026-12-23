import { Result, Schema } from "effect";
import type { JournalFact } from "../journal-fact.ts";
import {
  RECORD_DATA,
  RECORD_SUBJECTS,
  type RecordEvent,
  type RecordEventType,
  type RecordSubjectKind,
} from "./events.ts";
import { evolveRecord } from "./evolve.ts";
import { EMPTY_RECORD, type RecordWorld } from "./state.ts";

const isType = (type: string): type is RecordEventType => Object.hasOwn(RECORD_DATA, type);

const subjectKindOf = (kind: string): RecordSubjectKind | undefined =>
  RECORD_SUBJECTS.find((each) => each === kind);

const decodeAs = <K extends RecordEventType>(
  type: K,
  fact: JournalFact,
): Result.Result<(typeof RECORD_DATA)[K]["Type"], string> =>
  Result.mapError(
    Schema.decodeResult(Schema.fromJsonString(RECORD_DATA[type]))(fact.payload),
    () => `the payload of ${type} does not read`,
  );

/** Reads a journal row back as the event it was; what it cannot read is a failure that names it, never skipped. */
export const decodeRecordEvent = (fact: JournalFact): Result.Result<RecordEvent, string> => {
  const { type } = fact;
  if (!isType(type)) return Result.fail(`the record has no event ${type}`);
  const kind = subjectKindOf(fact.subjectKind);
  if (kind === undefined) return Result.fail(`${type} has the subject ${fact.subjectKind}`);
  if (fact.occurredAt === undefined) return Result.fail(`${type} has no day it belongs to`);
  const base = {
    subject: { kind, id: fact.subjectId },
    occurredAt: fact.occurredAt,
    ...(fact.cause === "change" || fact.cause === "correction" ? { cause: fact.cause } : {}),
  };
  switch (type) {
    case "record/MoodSet":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/MoodCleared":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/LineSet":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/LineCleared":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/DiarySaved":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/DiaryCleared":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/MemoSaved":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/MemoCleared":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/EmotionAdded":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/EmotionRevised":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/EmotionHidden":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/EmotionShown":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/EmotionDeleted":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/EmotionsReordered":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/PhotoAttached":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
    case "record/PhotoRemoved":
      return Result.map(decodeAs(type, fact), (data) => ({ type, ...base, data }));
  }
};

/** The rows a journal of the record makes when folded from its first event, starting from the default emotions. */
export const replayRecord = (
  facts: ReadonlyArray<JournalFact>,
): Result.Result<RecordWorld, string> => {
  let world = EMPTY_RECORD;
  for (const fact of facts) {
    const event = decodeRecordEvent(fact);
    if (Result.isFailure(event)) return Result.fail(event.failure);
    world = evolveRecord(world, event.success);
  }
  return Result.succeed(world);
};
