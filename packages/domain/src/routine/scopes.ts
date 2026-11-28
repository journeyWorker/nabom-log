import { Result } from "effect";
import { monthOfDay } from "../calendar.ts";
import type { JournalFact } from "../journal-fact.ts";
import type { RoutineEvent } from "./events.ts";
import { decodeRoutineEvent } from "./replay.ts";

/**
 * The routines, their weekdays and their days off: a change to any of them changes which days are occurrences, so a
 * device reads the routines, the rest periods and every month's stickers again.
 */
export const ROUTINE_LIST_SCOPE = "routine:list";

export const stickerMonthScope = (day: string): string => `routine:month:${monthOfDay(day)}`;

/** The ranges of the calendar an event changes, sorted. */
export const routineEventScopes = (event: RoutineEvent): ReadonlyArray<string> => {
  switch (event.type) {
    case "routine/StickerPlaced":
    case "routine/StickerRemoved":
      return [stickerMonthScope(event.data.on)];
    default:
      return [ROUTINE_LIST_SCOPE];
  }
};

export const routineScopes = (fact: JournalFact): Result.Result<ReadonlyArray<string>, string> =>
  Result.map(decodeRoutineEvent(fact), routineEventScopes);
