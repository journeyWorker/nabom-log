import type { ParsedQuery, TrialItem } from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface TrialStoreShape {
  /**
   * The items that match the query, in its sort and then by id, after the query's `after` position, at most `count`
   * of them. A store that cannot read fails with `StoreFailed`.
   */
  readonly list: (
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<TrialItem>, StoreFailed>;
}

/** Needed by the `trial` plugin: the SQL facade of its one table. */
export class TrialStore extends Context.Service<TrialStore, TrialStoreShape>()(
  "@nabom/application/ports/trial-store/TrialStore",
) {}
