import type { OverrideState, PlanItemState, SeriesState } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

/** What a person's plans have that is outdoors between two days: the plans, and the repeats with what was recorded on their days. */
export interface OutdoorFacts {
  readonly items: ReadonlyArray<PlanItemState>;
  readonly series: ReadonlyArray<SeriesState>;
  readonly overrides: ReadonlyArray<OverrideState>;
}

export interface OutdoorReaderShape {
  /** One person's plans that are marked outdoors (and every repeat, whose days may be) from `from` to `to`, read, never written. */
  readonly read: (
    owner: string,
    from: string,
    to: string,
  ) => Effect.Effect<OutdoorFacts, StoreFailed>;
  /** The cities, counties and districts that plans outdoors between two days are in (those with a place of their own), for every person. */
  readonly regions: (from: string, to: string) => Effect.Effect<ReadonlySet<string>, StoreFailed>;
}

/** Needed by `weather`: the schedule's rows, read for what is outdoors. */
export class OutdoorReader extends Context.Service<OutdoorReader, OutdoorReaderShape>()(
  "@nabom/application/ports/outdoor-reader/OutdoorReader",
) {}
