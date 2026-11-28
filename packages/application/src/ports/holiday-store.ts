import type { Holiday, ParsedQuery } from "@nabom/contract";
import type { HolidayDay } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface HolidayStoreShape {
  /** The holidays that match the query, in its sort and then by id, after its `after` position, at most `count` of them. */
  readonly list: (
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<Holiday>, StoreFailed>;
  /** Puts `days` in the place of the whole table in one atomic write: a reader sees the old table or the new one. */
  readonly replace: (days: ReadonlyArray<HolidayDay>) => Effect.Effect<void, StoreFailed>;
}

/** Needed by `holiday`: the one table of red days, the same for everyone. */
export class HolidayStore extends Context.Service<HolidayStore, HolidayStoreShape>()(
  "@nabom/application/ports/holiday-store/HolidayStore",
) {}
