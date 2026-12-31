import { DEFAULT_DAY_START, DEFAULT_ZONE, dayOf } from "@nabom/domain";
import { Clock, Effect, Random } from "effect";
import { TodayRequired } from "./failures.ts";

/** A UUIDv7 in its lowercase 36-character form: version 7, variant 10xx. The form of `--idempotency-key` and of every id. */
export const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

/** A day as the commands take it: `YYYY-MM-DD`. The server judges that it is a day that exists. */
export const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u;

const hex = (value: number, width: number): string => value.toString(16).padStart(width, "0");

/**
 * A UUIDv7 (RFC 9562) in its lowercase 36-character form: the 48 bits of the clock's millisecond, version 7, variant
 * 10xx, and random bits. The clock and the randomness are Effect's. It is the idempotency key of a write.
 */
export const uuidV7 = Effect.gen(function* () {
  const now = yield* Clock.currentTimeMillis;
  const a = yield* Random.nextIntBetween(0, 0x1000);
  const b = yield* Random.nextIntBetween(0, 0x4000);
  const c = yield* Random.nextIntBetween(0, 0x10000);
  const d = yield* Random.nextIntBetween(0, 0x100000000);
  const time = hex(now, 12);
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-7${hex(a, 3)}-${hex(0x8000 + b, 4)}-${hex(c, 4)}${hex(d, 8)}`;
});

/**
 * The day the person is in, in the zone of the app (`DEFAULT_ZONE`) and at the hour a day begins at until one is chosen
 * (D65: from midnight to six it is still yesterday), or the reason it cannot be told. It is the `today` a write carries,
 * which the server judges a day against with its own `dayOf`: the calendar day is a day ahead of it in those hours.
 */
export const todayHere = Effect.gen(function* () {
  const now = yield* Clock.currentTimeMillis;
  const day = yield* Effect.try({
    try: () => dayOf(now, DEFAULT_DAY_START),
    // failure-policy: a clock or a zone that cannot give a day is the refusal TODAY_REQUIRED, with the cause in its message
    catch: (cause) =>
      TodayRequired.make({
        message: `today in ${DEFAULT_ZONE} cannot be worked out: ${String(cause)}`,
      }),
  });
  if (!DAY.test(day))
    return yield* TodayRequired.fail({
      message: `today in ${DEFAULT_ZONE} came out as ${day}, which is no day`,
    });
  return day;
});
