import { Schema } from "effect";
import { Day } from "../day.ts";
import {
  RestId,
  RoutineColor,
  RoutineId,
  RoutineName,
  StickerId,
  StickerKind,
  Weekdays,
} from "./values.ts";

/** From `from` on, the routine is planned on `days`; the last rule whose `from` is not after a day is that day's. */
export const DayRule = Schema.Struct({ from: Day, days: Weekdays });
export type DayRule = typeof DayRule.Type;

/**
 * A routine as the journal folds it. The name and the color have no history (a new name shows on old stickers); the
 * weekdays do (`dayRules`), so changing them never changes a day that is past. `archivedFrom` is the first day it makes
 * no occurrence; archiving is not deleting.
 */
export const RoutineState = Schema.Struct({
  id: RoutineId,
  name: RoutineName,
  color: RoutineColor,
  order: Schema.Int,
  createdOn: Day,
  dayRules: Schema.Array(DayRule),
  archivedFrom: Schema.optionalKey(Day),
});
export type RoutineState = typeof RoutineState.Type;

/** One routine's days off, one row for each routine of a rest period, so each can end on its own day. */
export const RestRow = Schema.Struct({
  restId: RestId,
  routineId: RoutineId,
  from: Day,
  to: Schema.optionalKey(Day),
  reviewOn: Schema.optionalKey(Day),
});
export type RestRow = typeof RestRow.Type;

export const StickerState = Schema.Struct({
  id: StickerId,
  routineId: RoutineId,
  on: Day,
  kind: StickerKind,
});
export type StickerState = typeof StickerState.Type;

/** The rows a command reads, by key. A command loads what it decides on; nothing else is in it. */
export interface RoutineWorld {
  readonly routines: ReadonlyMap<string, RoutineState>;
  readonly rests: ReadonlyMap<string, RestRow>;
  readonly stickers: ReadonlyMap<string, StickerState>;
}

export const EMPTY_ROUTINES: RoutineWorld = {
  routines: new Map(),
  rests: new Map(),
  stickers: new Map(),
};

export const restKey = (restId: string, routineId: string): string => `${restId}/${routineId}`;
