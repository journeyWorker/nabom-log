import { HolidaySource } from "@nabom/application";
import { Duration, Effect, ManagedRuntime, Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { FETCH_LIMITS, HolidaySourceGoogle } from "../../src/holiday-google/index.ts";

const taken = (fetchText: Parameters<typeof HolidaySourceGoogle>[0], limits = FETCH_LIMITS) => {
  const runtime = ManagedRuntime.make(HolidaySourceGoogle(fetchText, limits));
  return runtime
    .runPromise(HolidaySource.use((source) => source.calendar).pipe(Effect.result))
    .finally(() => runtime.dispose());
};

const failure = (done: Awaited<ReturnType<typeof taken>>): string =>
  Result.isFailure(done) ? done.failure.message : "";

describe("the public calendar is taken within limits", () => {
  test("schedule.holiday.11: a calendar that does not come in time is a failure at the time limit", async () => {
    // an answer that never comes: it ends when the request's signal says the time is up
    const silent = (_url: string, init: { readonly signal: AbortSignal }) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason));
      });
    const done = await taken(silent, { ...FETCH_LIMITS, timeout: Duration.millis(30) });
    expect(failure(done)).toBe("the holiday calendar did not answer in 30 ms");
    // the real limit is ten seconds
    expect(Duration.toMillis(FETCH_LIMITS.timeout)).toBe(10_000);
  });

  test("schedule.holiday.11: a body over the size limit is a failure whether it says its size or not, and one at the limit is taken", async () => {
    const limits = { ...FETCH_LIMITS, maxBytes: 64 };
    const calendar = (size: number) => `BEGIN:VCALENDAR\r\n${"x".repeat(size - 17)}`;
    const stream = (text: string) =>
      new Response(
        new ReadableStream({
          start: (controller) => {
            controller.enqueue(new TextEncoder().encode(text));
            controller.close();
          },
        }),
      );
    const unsaid = await taken(() => Promise.resolve(stream(calendar(65))), limits);
    expect(failure(unsaid)).toBe("the holiday calendar is larger than 64 bytes");
    const said = await taken(
      () =>
        Promise.resolve(
          new Response("BEGIN:VCALENDAR", { headers: { "content-length": "100000" } }),
        ),
      limits,
    );
    expect(failure(said)).toBe("the holiday calendar is larger than 64 bytes");
    const exact = await taken(() => Promise.resolve(stream(calendar(64))), limits);
    expect(Result.isSuccess(exact)).toBe(true);
  });
});
