import { Clock, Effect, Random } from "effect";

const hex = (value: number, width: number): string => value.toString(16).padStart(width, "0");

/**
 * A UUIDv7 (RFC 9562) in its lowercase 36-character form: the 48 bits of the clock's millisecond, version 7, variant
 * 10xx, and random bits. The clock and the randomness are Effect's, so a test can fix both.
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
