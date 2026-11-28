import { ForecastSource } from "@nabom/application";
import { Effect, Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { ForecastSourceKma } from "../../src/weather-kma/index.ts";

const KEY = "k3y+with/special=chars";

const envelope = (code: string, items: ReadonlyArray<unknown> = []): Response =>
  Response.json({
    response: {
      header: { resultCode: code, resultMsg: code },
      ...(code === "00" ? { body: { items: { item: items } } } : {}),
    },
  });

const ask = (key: string | undefined, answer: (url: string) => Promise<Response>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const source = yield* ForecastSource;
      return yield* source.midLand("11B00000", "202611281800").pipe(Effect.result);
    }).pipe(Effect.provide(ForecastSourceKma(key, (url) => answer(url)))),
  );

describe("the weather service source", () => {
  test("weather.source.01: the key is sent encoded once, and a service that answers with a code says why it gave nothing", async () => {
    const urls: Array<string> = [];
    for (const [code, reason] of [
      ["03", "no-data"],
      ["22", "limit"],
      ["30", "key"],
      ["99", "unavailable"],
    ] as const) {
      const got = await ask(KEY, (url) => {
        urls.push(url);
        return Promise.resolve(envelope(code));
      });
      expect(Result.isFailure(got) && got.failure.reason).toBe(reason);
    }
    expect(urls[0]).toContain(`serviceKey=${encodeURIComponent(KEY)}`);
    expect(urls[0]).not.toContain(`serviceKey=${KEY}`);
  });

  test("weather.source.02: no key is a refusal before anything is asked, and an error that names the key does not carry it out", async () => {
    let asked = 0;
    const none = await ask(undefined, () => {
      asked += 1;
      return Promise.resolve(envelope("00"));
    });
    expect(Result.isFailure(none) && none.failure.reason).toBe("key");
    expect(asked).toBe(0);
    const broken = await ask(KEY, (url) => Promise.reject(new Error(`connect failed: ${url}`)));
    if (Result.isSuccess(broken)) throw new Error("it was to fail");
    expect(broken.failure.reason).toBe("unavailable");
    expect(broken.failure.message).not.toContain(KEY);
    expect(broken.failure.message).not.toContain(encodeURIComponent(KEY));
  });

  test("weather.source.03: a gateway error and an answer that is not the service's are unavailable, not data", async () => {
    const down = await ask(KEY, () => Promise.resolve(new Response("bad", { status: 502 })));
    expect(Result.isFailure(down) && down.failure.reason).toBe("unavailable");
    const page = await ask(KEY, () => Promise.resolve(new Response("<html>login</html>")));
    expect(Result.isFailure(page) && page.failure.reason).toBe("unavailable");
  });
});
