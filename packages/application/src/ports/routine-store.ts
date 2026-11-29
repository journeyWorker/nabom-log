import type { ParsedQuery } from "@nabom/contract";
import {
  RestRow,
  ROUTINE_REFUSALS,
  type RoutineDecision,
  RoutineState,
  type RoutineWorld,
  StickerState,
} from "@nabom/domain";
import type { InputInvalid, StoreFailed } from "@nabom/kernel";
import { Context, type Effect, Schema } from "effect";
import type { CommitErrors, CommitRequestKey } from "./commit-key.ts";

/** A command the rule refused, with its reason; the use case turns it into the operation's failure. */
export class RoutineRefused extends Schema.TaggedError<RoutineRefused>()("RoutineRefused", {
  reason: Schema.Literals(ROUTINE_REFUSALS),
}) {}

/** What a write answers and what a retry of it gets back: the end of the journal, the ranges touched, the rows loaded after it. */
export const RoutineWritten = Schema.Struct({
  head: Schema.Int,
  scopes: Schema.Array(Schema.String),
  routines: Schema.Array(RoutineState),
  rests: Schema.Array(RestRow),
  stickers: Schema.Array(StickerState),
});
export type RoutineWritten = typeof RoutineWritten.Type;

/** The rows a command loads before it decides. A row that is not there is simply not loaded. */
export interface RoutineReader {
  /** Every routine of the person: a new one goes at the bottom of all. */
  readonly routines: Effect.Effect<void, StoreFailed>;
  readonly routine: (id: string) => Effect.Effect<void, StoreFailed>;
  /** The days off of one routine. */
  readonly routineRests: (routineId: string) => Effect.Effect<void, StoreFailed>;
  /** Every row of one rest period, one for each routine in it. */
  readonly rest: (restId: string) => Effect.Effect<void, StoreFailed>;
  readonly sticker: (id: string) => Effect.Effect<void, StoreFailed>;
  /** The stickers of a routine from `from` through `to` (no end: all after). */
  readonly stickers: (
    routineId: string,
    from: string,
    to?: string,
  ) => Effect.Effect<void, StoreFailed>;
  readonly snapshot: () => RoutineWorld;
}

export interface RoutineStoreShape {
  readonly listRoutines: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<RoutineState>, StoreFailed>;
  readonly listStickers: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<StickerState>, StoreFailed>;
  readonly listRests: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<RestRow>, StoreFailed>;
  /** One command, written once: the store folds the decision's events over the loaded rows and commits them with the idempotency record. */
  readonly write: (
    request: CommitRequestKey,
    run: (reader: RoutineReader) => Effect.Effect<RoutineDecision, StoreFailed | InputInvalid>,
  ) => Effect.Effect<RoutineWritten, CommitErrors | RoutineRefused>;
}

/** Needed by `routine`: the SQL facade of the routines' rows and the journal's write path for them. */
export class RoutineStore extends Context.Service<RoutineStore, RoutineStoreShape>()(
  "@nabom/application/ports/routine-store/RoutineStore",
) {}
