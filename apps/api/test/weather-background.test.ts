import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi, testNow } from "../../../tools/test-support/api.ts";
import { as, person, TODAY } from "./support.ts";
import { atKst, fakeKma, type FakeKma, KMA_KEY, weatherOf } from "./weather-support.ts";

const ZONES = readFileSync(
  join(import.meta.dirname, "../../../packages/domain/test/fixtures/kma-zones.json"),
  "utf8",
);

/**
 * The deployed Worker answers a read and then does what it asked for after the answer (`waitUntil`); this app is started
 * the same way (`detachBackground`), so a request is answered before the weather service has answered anything.
 */
let api: StartedApi;
let boss: string;
let kma: FakeKma;

beforeAll(async () => {
  api = await startApi({
    weatherFetch: (url) => kma.fetch(url),
    kmaKey: KMA_KEY,
    detachBackground: true,
  });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});
beforeEach(() => {
  kma = fakeKma(ZONES, testNow);
});

const choose = (cookie: string, region: string) =>
  as(api, cookie).write("PATCH", "/v1/profiles/me", { homeRegion: region });

describe("the weather read by a person", () => {
  test("weather.background.01: choosing a place and reading it are answered while the weather service has not answered, with what is kept, and the weather is there for the next read", async () => {
    const who = await person(api, boss, "bg1");
    const unblock = Promise.withResolvers<void>();
    const answer = kma.fetch;
    // the weather service hangs until the test lets it go
    kma.fetch = async (url: string) => {
      await unblock.promise;
      return answer(url);
    };
    const started = performance.now();
    await atKst(TODAY, "05:15", async () => {
      expect((await choose(who.cookie, "11440")).status).toBe(200);
      const read = await weatherOf(api, who.cookie);
      expect(read.status).toBe(200);
      expect(read.body.data.items).toEqual([]);
    });
    // nothing waited for it: a Worker that did would have been held for its timeout (ten seconds a call)
    expect(performance.now() - started).toBeLessThan(3000);
    expect(kma.calls.length).toBe(0);
    unblock.resolve();
    await api.idle();
    expect(kma.calls.length).toBeGreaterThan(0);
    await atKst(TODAY, "05:15", async () => {
      expect((await weatherOf(api, who.cookie)).body.data.items.length).toBeGreaterThan(0);
    });
  });

  test("weather.background.02: a place whose weather could not be taken is not asked for again by every read for five minutes, and is after them", async () => {
    const who = await person(api, boss, "bg2");
    kma.weather.mode = "down";
    await atKst(TODAY, "05:15", async () => {
      await choose(who.cookie, "47940");
      await api.idle();
      const asked = kma.calls.length;
      expect(asked).toBeGreaterThan(0);
      for (let n = 0; n < 5; n += 1) {
        await weatherOf(api, who.cookie);
        await api.idle();
      }
      expect(kma.calls.length).toBe(asked);
    });
    await atKst(TODAY, "05:21", async () => {
      const before = kma.calls.length;
      await weatherOf(api, who.cookie);
      await api.idle();
      expect(kma.calls.length).toBeGreaterThan(before);
    });
  });
});
