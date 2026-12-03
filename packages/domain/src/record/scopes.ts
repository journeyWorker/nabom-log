import { Result } from "effect";
import { monthOfDay } from "../calendar.ts";
import type { JournalFact } from "../journal-fact.ts";
import type { RecordEvent } from "./events.ts";
import { decodeRecordEvent } from "./replay.ts";

/** The emotion list: a device reads it again when any emotion is added, changed, hidden, deleted or put in another order. */
export const RECORD_MOODS_SCOPE = "record:moods";

export const recordMonthScope = (day: string): string => `record:month:${monthOfDay(day)}`;

/** The ranges of the calendar an event changes. */
export const recordEventScopes = (event: RecordEvent): ReadonlyArray<string> => {
  switch (event.type) {
    case "record/EmotionAdded":
    case "record/EmotionRevised":
    case "record/EmotionHidden":
    case "record/EmotionShown":
    case "record/EmotionDeleted":
    case "record/EmotionsReordered":
      return [RECORD_MOODS_SCOPE];
    default:
      return [recordMonthScope(event.data.day)];
  }
};

export const recordScopes = (fact: JournalFact): Result.Result<ReadonlyArray<string>, string> =>
  Result.map(decodeRecordEvent(fact), recordEventScopes);
