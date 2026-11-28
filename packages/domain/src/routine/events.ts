import { EventEnvelope } from "@nabom/kernel";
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

/**
 * The facts of the routines (ADR 0004, 0006). Every change that has an effective day carries it: a replay does not work
 * it out again, so a sticker taken off afterwards never moves a day that was decided.
 */
export const RoutineAddedData = Schema.Struct({
  name: RoutineName,
  color: RoutineColor,
  days: Weekdays,
  order: Schema.Int,
  createdOn: Day,
});
export const RoutineRevisedData = Schema.Struct({
  name: Schema.optionalKey(RoutineName),
  color: Schema.optionalKey(RoutineColor),
  days: Schema.optionalKey(Weekdays),
  effectiveFrom: Schema.optionalKey(Day),
});
export const RoutineArchivedData = Schema.Struct({ effectiveFrom: Day });
export const RoutinesReorderedData = Schema.Struct({ order: Schema.Array(RoutineId) });
export const StickerPlacedData = Schema.Struct({
  routineId: RoutineId,
  on: Day,
  kind: StickerKind,
});
export const StickerRemovedData = Schema.Struct({
  routineId: RoutineId,
  on: Day,
  kind: StickerKind,
});
export const RestStartedData = Schema.Struct({
  routines: Schema.Array(RoutineId),
  from: Day,
  to: Schema.optionalKey(Day),
  reviewOn: Schema.optionalKey(Day),
});
/** For each routine of the rest: the last day off it keeps, or null when nothing of it remains (it had not begun). */
export const RestEndedData = Schema.Struct({
  ends: Schema.Array(Schema.Struct({ routineId: RoutineId, to: Schema.NullOr(Day) })),
});
export const RestExtendedData = Schema.Struct({
  routines: Schema.Array(RoutineId),
  reviewOn: Day,
});

export const RoutineAdded = EventEnvelope("routine/RoutineAdded", RoutineAddedData);
export const RoutineRevised = EventEnvelope("routine/RoutineRevised", RoutineRevisedData);
export const RoutineArchived = EventEnvelope("routine/RoutineArchived", RoutineArchivedData);
export const RoutinesReordered = EventEnvelope("routine/RoutinesReordered", RoutinesReorderedData);
export const StickerPlaced = EventEnvelope("routine/StickerPlaced", StickerPlacedData);
export const StickerRemoved = EventEnvelope("routine/StickerRemoved", StickerRemovedData);
export const RestStarted = EventEnvelope("routine/RestStarted", RestStartedData);
export const RestEnded = EventEnvelope("routine/RestEnded", RestEndedData);
export const RestExtended = EventEnvelope("routine/RestExtended", RestExtendedData);

/** The payload Schema of each event type of the routines. */
export const ROUTINE_DATA = {
  "routine/RoutineAdded": RoutineAddedData,
  "routine/RoutineRevised": RoutineRevisedData,
  "routine/RoutineArchived": RoutineArchivedData,
  "routine/RoutinesReordered": RoutinesReorderedData,
  "routine/StickerPlaced": StickerPlacedData,
  "routine/StickerRemoved": StickerRemovedData,
  "routine/RestStarted": RestStartedData,
  "routine/RestEnded": RestEndedData,
  "routine/RestExtended": RestExtendedData,
} as const;

export type RoutineEventType = keyof typeof ROUTINE_DATA;
type DataOf = { readonly [K in RoutineEventType]: (typeof ROUTINE_DATA)[K]["Type"] };

/** An event a decision makes, before the journal gives it an id, a `seq` and a time. */
export type RoutineEvent = {
  readonly [K in RoutineEventType]: {
    readonly type: K;
    readonly subject: {
      readonly kind: "routine" | "routine-order" | "rest-period" | "sticker";
      readonly id: string;
    };
    readonly occurredAt: string;
    readonly cause?: "change" | "correction";
    readonly data: DataOf[K];
  };
}[RoutineEventType];

export { RestId, StickerId };
