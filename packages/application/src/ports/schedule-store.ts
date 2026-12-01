import type { ParsedQuery } from "@nabom/contract";
import {
  type Decision,
  type ListOrderState,
  OverrideState,
  PlanItemState,
  REFUSALS,
  SeriesState,
  type World,
} from "@nabom/domain";
import type { InputInvalid, StoreFailed } from "@nabom/kernel";
import { Context, type Effect, Schema } from "effect";
import type { CommitErrors, CommitRequestKey } from "./commit-key.ts";

/** A command the rule refused, with its reason; the use case turns it into the operation's failure. */
export class ScheduleRefused extends Schema.TaggedError<ScheduleRefused>()("ScheduleRefused", {
  reason: Schema.Literals(REFUSALS),
}) {}

/**
 * What a write answers and what a retry of it gets back: the end of the journal, the ranges it touched, and the rows
 * the command loaded as they are after it (the answer is read from them).
 */
export const Written = Schema.Struct({
  head: Schema.Int,
  scopes: Schema.Array(Schema.String),
  items: Schema.Array(PlanItemState),
  series: Schema.Array(SeriesState),
  overrides: Schema.Array(OverrideState),
});
export type Written = typeof Written.Type;

/** The rows a command loads before it decides. Loading is by key; a row that is not there is simply not loaded. */
export interface ScheduleReader {
  readonly item: (id: string) => Effect.Effect<void, StoreFailed>;
  /** Every item of a postponement chain, by the root they share. */
  readonly chain: (root: string) => Effect.Effect<void, StoreFailed>;
  /** A repeat and every override recorded on its occurrences. */
  readonly series: (id: string) => Effect.Effect<void, StoreFailed>;
  /** Every plan that hangs on a key: the first plan of a chain, or `<seriesId>/<day>`. */
  readonly children: (key: string) => Effect.Effect<void, StoreFailed>;
  /** Every plan that hangs on a day of a repeat. */
  readonly seriesChildren: (seriesId: string) => Effect.Effect<void, StoreFailed>;
  /** The order of one list (D100), when one was given. */
  readonly order: (list: string) => Effect.Effect<void, StoreFailed>;
  /** The rows loaded so far. */
  readonly snapshot: () => World;
}

export interface ScheduleStoreShape {
  /** The person's items that match the query, in its sort and then by id, after its position, at most `count`. */
  readonly list: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<PlanItemState>, StoreFailed>;
  readonly listSeries: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<SeriesState>, StoreFailed>;
  /** The orders of the person's lists that match the query, by the list's name, after its position, at most `count`. */
  readonly listOrders: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<ListOrderState>, StoreFailed>;
  /**
   * The repeats that started by `to` (an ended one can still hold a kept occurrence), and the overrides recorded on days
   * between `from` and `to`.
   */
  readonly repeatsBetween: (
    owner: string,
    from: string,
    to: string,
  ) => Effect.Effect<
    {
      readonly series: ReadonlyArray<SeriesState>;
      readonly overrides: ReadonlyArray<OverrideState>;
    },
    StoreFailed
  >;
  /**
   * One command, written once: `run` loads the rows it decides on and returns the decision; the store folds the events
   * over them and commits the events, the idempotency record and the rows that changed in one atomic batch.
   */
  readonly write: (
    request: CommitRequestKey,
    run: (reader: ScheduleReader) => Effect.Effect<Decision, StoreFailed | InputInvalid>,
  ) => Effect.Effect<Written, CommitErrors | ScheduleRefused>;
}

/** Needed by `schedule`: the SQL facade of the schedule's rows and the journal's write path for them. */
export class ScheduleStore extends Context.Service<ScheduleStore, ScheduleStoreShape>()(
  "@nabom/application/ports/schedule-store/ScheduleStore",
) {}
