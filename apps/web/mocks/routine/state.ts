/** The state the mock keeps for the `routine` plugin. Types only: `types.ts` imports this, so it imports nothing of the mock. */
import type { RestRow, RoutineState, StickerState } from "@nabom/domain";

/** The rows the routine rules (`@nabom/domain`) fold, as arrays so the state is JSON. Read by the insight mock too. */
export interface RoutineMock {
  routines: RoutineState[];
  rests: RestRow[];
  stickers: StickerState[];
}
