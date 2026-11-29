import { Clock, Effect } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { todayHere } from "../src/ids.ts";

/** The clock of the app at one moment; only the wall time is asked of it. */
const clockAt = (epochMs: number): Clock.Clock => {
  const real = Effect.runSync(Clock.clockWith(Effect.succeed));
  return {
    currentTimeMillisUnsafe: () => epochMs,
    currentTimeMillis: Effect.succeed(epochMs),
    currentTimeNanosUnsafe: () => BigInt(epochMs) * 1_000_000n,
    currentTimeNanos: Effect.succeed(BigInt(epochMs) * 1_000_000n),
    monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
    monotonicTimeNanos: real.monotonicTimeNanos,
    sleep: (duration) => real.sleep(duration),
  };
};

const todayAt = (korean: string): Promise<string> =>
  Effect.runPromise(
    todayHere.pipe(Effect.provideService(Clock.Clock, clockAt(Date.parse(`${korean}+09:00`)))),
  );

describe("the day a command is made on, as the person's day has it (D65)", () => {
  test("from midnight to six it is still yesterday, the server's own day, not the calendar's", async () => {
    expect(await todayAt("2026-11-30T00:00:00")).toBe("2026-11-29");
    expect(await todayAt("2026-11-30T00:30:00")).toBe("2026-11-29");
    expect(await todayAt("2026-11-30T05:59:00")).toBe("2026-11-29");
  });

  test("from six the day is the calendar's", async () => {
    expect(await todayAt("2026-11-30T06:00:00")).toBe("2026-11-30");
    expect(await todayAt("2026-11-30T12:00:00")).toBe("2026-11-30");
    expect(await todayAt("2026-11-30T23:59:00")).toBe("2026-11-30");
  });
});
