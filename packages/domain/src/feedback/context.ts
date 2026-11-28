import { Schema } from "effect";

const token = (max: number) =>
  Schema.String.check(Schema.isPattern(new RegExp(`^[A-Za-z0-9._+-]{1,${max}}$`)));

/**
 * The route's pattern of the screen the person was on, the way the router writes it (`/day/$date`): letters and the
 * signs of a pattern only, so no date and no title can be in it.
 */
export const FeedbackScreen = Schema.String.check(Schema.isPattern(/^\/[A-Za-z$_/-]{0,79}$/));

const FeedbackFailure = Schema.Struct({
  /** A code of the failure registry (`PHOTO_INVALID`). */
  code: Schema.String.check(Schema.isPattern(/^[A-Z][A-Z0-9_]{1,63}$/)),
  requestId: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,64}$/)),
});

const dimension = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20000 }));

/**
 * What goes with a report without the person writing it (ADR 0013 decisions 6 and 7), and all of it: the device shows
 * it before sending and the server takes no more. Every text field is a token of a fixed form, so no sentence of the
 * person's, no title and no email can travel in it. The screen is a pattern with no date.
 */
export const FeedbackContext = Schema.Struct({
  screen: FeedbackScreen,
  app: Schema.Struct({ build: token(40), contract: Schema.Int }),
  device: Schema.Struct({
    os: Schema.Literals(["ios", "android", "other"]),
    osVersion: token(20),
    /** Whether the app is installed on the home screen. */
    installed: Schema.Boolean,
    /** Whether the browser promised to keep the app's storage (`navigator.storage.persisted()`). */
    persisted: Schema.Boolean,
    screen: Schema.Struct({ width: dimension, height: dimension }),
    language: token(20),
    timeZone: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_+/-]{1,40}$/)),
  }),
  /** How many records the device has not been able to send yet. */
  unsent: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000 })),
  /** The latest failures the device saw, newest first: at most five. */
  failures: Schema.Array(FeedbackFailure).check(Schema.isMaxLength(5)),
});
export type FeedbackContext = typeof FeedbackContext.Type;
