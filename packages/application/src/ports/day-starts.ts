import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface DayStartsShape {
  /** The hour a person's day begins at: the one they chose, or the default (6) until they do. */
  readonly of: (owner: string) => Effect.Effect<number, StoreFailed>;
  readonly set: (owner: string, hour: number) => Effect.Effect<void, StoreFailed>;
}

/** Needed by what decides what day it is for a person: where the hour their day begins at is kept. Not in the journal. */
export class DayStarts extends Context.Service<DayStarts, DayStartsShape>()(
  "@nabom/application/ports/day-starts/DayStarts",
) {}
