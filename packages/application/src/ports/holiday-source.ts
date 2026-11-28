import { Context, type Effect, Schema } from "effect";

/** The public calendar did not give its text: it did not answer, said to wait or no, or answered with something that is not a calendar. */
export class HolidaySourceFailed extends Schema.TaggedError<HolidaySourceFailed>()(
  "HolidaySourceFailed",
  { message: Schema.String },
) {}

export interface HolidaySourceShape {
  /** The text (`.ics`) of the public holiday calendar of South Korea. */
  readonly calendar: Effect.Effect<string, HolidaySourceFailed>;
}

/** Needed by the daily refresh: where the public holidays are taken from. No account and no key. */
export class HolidaySource extends Context.Service<HolidaySource, HolidaySourceShape>()(
  "@nabom/application/ports/holiday-source/HolidaySource",
) {}
