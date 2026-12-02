/** The state the mock keeps for the `record` plugin. Types only: `types.ts` imports this, so it imports nothing of the mock. */
import type { DayState, EmotionState, PhotoState } from "@nabom/domain";

/**
 * The rows the record rules (`@nabom/domain`) fold, as arrays so the state is JSON: the person's emotion list (the
 * fourteen everyone starts with are in it), the days that hold something, the photos on days, and the ids uploaded.
 * The bytes of a photo are not here (`localStorage` is small): `record/photos.ts` keeps them. Read by the insight mock too.
 */
export interface RecordMock {
  emotions: EmotionState[];
  days: DayState[];
  photos: PhotoState[];
  uploads: string[];
}
