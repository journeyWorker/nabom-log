import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_CALLS_PER_RUN } from "@nabom/application";
import { REGIONS } from "@nabom/domain";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import {
  decryptPush,
  makeDevice,
  makeVapidKeys,
} from "../../../packages/adapters/test/push-webpush/support.ts";
import { signInAs, startApi, type StartedApi, testNow } from "../../../tools/test-support/api.ts";
import { as, itemId, person, TODAY } from "./support.ts";
import { atKst, countOf, fakeKma, type FakeKma, KMA_KEY, weatherOf } from "./weather-support.ts";

const ZONES = readFileSync(
  join(import.meta.dirname, "../../../packages/domain/test/fixtures/kma-zones.json"),
  "utf8",
);

const MAPO = "11440";

let api: StartedApi;
let boss: string;
let kma: FakeKma;
const pushed: Array<Uint8Array<ArrayBuffer>> = [];
let device: Awaited<ReturnType<typeof makeDevice>>;

beforeAll(async () => {
  api = await startApi({
    weatherFetch: (url) => kma.fetch(url),
    kmaKey: KMA_KEY,
    vapid: { ...(await makeVapidKeys()), subject: "mailto:ops@example.com" },
    pushFetch: (_endpoint, init) => {
      const body = init.body;
      if (!(body instanceof Uint8Array)) throw new Error("the push body is bytes");
      pushed.push(new Uint8Array(body));
      return Promise.resolve(new Response(null, { status: 201 }));
    },
  });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});
beforeEach(async () => {
  kma = fakeKma(ZONES, testNow);
  pushed.length = 0;
  device = await makeDevice();
  await api.db.batch(
    [
      "forecast_short",
      "forecast_ultra",
      "forecast_uv",
      "forecast_mid",
      "region_zones",
      "weather_settings",
      "push_subscriptions",
      "rain_notices",
      "plan_items",
    ].map((table) => api.db.prepare(`DELETE FROM ${table}`)),
  );
});

interface Hour {
  hour: number;
  pty: number;
  pop?: number;
  temp?: number;
  source?: string;
}
interface Day {
  on: string;
  issued: string;
  hours?: Array<Hour>;
  now?: { at: string; temp?: number; feel?: number; pty: number };
}

const choose = (cookie: string, region = MAPO) =>
  as(api, cookie).write("PATCH", "/v1/profiles/me", { homeRegion: region });
const read = async (cookie: string): Promise<Array<Day>> => {
  const got = await weatherOf(api, cookie);
  expect(got.status).toBe(200);
  return got.body.data.items;
};
const ultraCalls = () =>
  kma.calls.filter(
    (call) => call.service === "getUltraSrtNcst" || call.service === "getUltraSrtFcst",
  );
const named = (service: string) => kma.calls.filter((call) => call.service === service);

describe("weather: the ultra-short-term, taken as often as the service has it", () => {
  test("weather.fresh.01: the Cron takes the observation of the hour and the ultra-short-term forecast of the half hour before, for the place people live in", async () => {
    const me = await person(api, boss, "hourly");
    await atKst(TODAY, "14:45", async () => {
      await choose(me.cookie);
      kma.calls.length = 0;
      await api.db.prepare("DELETE FROM forecast_ultra").run();
      const took = await api.refreshWeather();
      expect(took.ultra).toBe(2);
      expect(named("getUltraSrtNcst").map((call) => call.params.get("base_time"))).toEqual([
        "1400",
      ]);
      expect(named("getUltraSrtFcst").map((call) => call.params.get("base_time"))).toEqual([
        "1330",
      ]);
      expect(named("getUltraSrtNcst")[0]?.params.get("nx")).toBe("59");
      expect(named("getUltraSrtNcst")[0]?.params.get("serviceKey")).toBe(KMA_KEY);
      const kept = await api.db
        .prepare("SELECT kind, base FROM forecast_ultra ORDER BY kind")
        .all<{ kind: string; base: string }>();
      expect(kept.results).toEqual([
        { kind: "fcst", base: `${TODAY}T13` },
        { kind: "now", base: `${TODAY}T14` },
      ]);
    });
  });

  test("weather.fresh.02: a run between two issues asks nothing; the forecast is asked at a quarter past, the observation at twenty to", async () => {
    const me = await person(api, boss, "edges");
    await atKst(TODAY, "14:45", () => choose(me.cookie));
    const at = async (time: string): Promise<Array<string>> => {
      kma.calls.length = 0;
      await atKst(TODAY, time, () => api.refreshWeather());
      return ultraCalls().map((call) => `${call.service}:${call.params.get("base_time")}`);
    };
    // 15:00's observation is had at 15:40 and 14:30's forecast at 15:15
    expect(await at("14:55")).toEqual([]);
    expect(await at("15:15")).toEqual(["getUltraSrtFcst:1430"]);
    expect(await at("15:40")).toEqual(["getUltraSrtNcst:1500"]);
    expect(await at("15:50")).toEqual([]);
  });

  test("weather.fresh.03: what was measured and the next six hours are the ultra-short-term's, and the short-term stays for the hours after them", async () => {
    const me = await person(api, boss, "newest");
    kma.weather.rain.set(TODAY, { from: 15, until: 23, pop: 80 });
    kma.weather.nowTemp = 7;
    await atKst(TODAY, "14:45", async () => {
      await choose(me.cookie);
      const [today] = await read(me.cookie);
      const hours = today?.hours ?? [];
      const bySource = (source: string) =>
        hours.filter((hour) => hour.source === source).map((hour) => hour.hour);
      expect(bySource("obs")).toEqual([]);
      expect(bySource("ultra")).toEqual([14, 15, 16, 17, 18, 19]);
      expect(bySource("short").slice(0, 3)).toEqual([20, 21, 22]);
      // the short-term forecast said rain from 15:00; the ultra-short-term says the next six hours are dry, and wins
      expect(hours.filter((hour) => hour.source === "ultra").map((hour) => hour.pty)).toEqual([
        0, 0, 0, 0, 0, 0,
      ]);
      expect(hours.find((hour) => hour.hour === 21)?.pty).toBe(1);
      expect(today?.now).toMatchObject({ at: `${TODAY}T14:00:00+09:00`, temp: 7, pty: 0 });
      expect(today?.now?.feel).toBeDefined();
      expect(today?.issued).toBe(`${TODAY}T14:00:00+09:00`);
    });
  });

  test("weather.fresh.04: reading a place whose ultra-short-term weather is over an hour old takes it again on the spot, within the hour it does not", async () => {
    const me = await person(api, boss, "reader");
    await atKst(TODAY, "09:15", () => choose(me.cookie));
    kma.calls.length = 0;
    await atKst(TODAY, "09:55", () => read(me.cookie));
    expect(ultraCalls()).toEqual([]);
    await atKst(TODAY, "10:20", () => read(me.cookie));
    expect(named("getUltraSrtNcst").map((call) => call.params.get("base_time"))).toEqual(["0900"]);
    expect(named("getUltraSrtFcst").map((call) => call.params.get("base_time"))).toEqual(["0930"]);
    await atKst(TODAY, "10:30", () => read(me.cookie));
    expect(ultraCalls()).toHaveLength(2);
  });

  test("weather.fresh.05: readers that come together for a place that has gone stale make one call for it", async () => {
    const people = await Promise.all(
      ["a", "b", "c", "d", "e", "f"].map((name) => person(api, boss, `crowd${name}`)),
    );
    await atKst(TODAY, "12:00", async () => {
      await choose(people[0]?.cookie ?? "");
      for (const each of people) await choose(each.cookie);
      await api.db.prepare("DELETE FROM forecast_ultra").run();
      kma.calls.length = 0;
      const answers = await Promise.all(people.map((each) => read(each.cookie)));
      expect(answers.every((days) => days.length > 0)).toBe(true);
      expect(named("getUltraSrtNcst")).toHaveLength(1);
      expect(named("getUltraSrtFcst")).toHaveLength(1);
    });
  });

  test("weather.fresh.06: when the service has nothing for the hour the ultra-short-term is read as the short-term's, and asked again by the next run", async () => {
    const me = await person(api, boss, "patient");
    await atKst(TODAY, "05:15", async () => {
      await choose(me.cookie);
      await api.db.prepare("DELETE FROM forecast_ultra").run();
      kma.weather.mode = { code: "03" };
      const took = await api.refreshWeather();
      expect(took.ultra).toBe(0);
      expect(await countOf(api, "forecast_ultra")).toBe(0);
      const [today] = await read(me.cookie);
      expect(today?.now).toBeUndefined();
      expect(today?.hours?.every((hour) => hour.source === "short")).toBe(true);
      kma.weather.mode = "normal";
      expect((await api.refreshWeather()).ultra).toBe(2);
    });
  });
});

describe("weather: the day's calls", () => {
  test("weather.fresh.07: one run asks the service no more than its budget, the most perishable first, and the next runs go on until everything is taken once", async () => {
    const grids = new Map(REGIONS.map((region) => [`${region.nx},${region.ny}`, region]));
    // as few grids as still want more ultra-short-term calls, two each, than one run may make
    const places = Math.floor(MAX_CALLS_PER_RUN / 2) + 1;
    const regions = [...grids.values()].slice(0, places);
    await api.db.batch(
      regions.map((region, at) =>
        api.db
          .prepare("INSERT INTO weather_settings (owner, home_region) VALUES (?, ?)")
          .bind(`usr_many${at}`, region.code),
      ),
    );
    await atKst(TODAY, "14:45", async () => {
      await api.refreshZones();
      kma.calls.length = 0;
      const first = await api.refreshWeather();
      expect(kma.calls).toHaveLength(MAX_CALLS_PER_RUN);
      // two ultra-short-term calls a grid are wanted, the budget is made, and nothing of the short-term yet
      expect(first).toMatchObject({ ultra: MAX_CALLS_PER_RUN, short: 0, failed: 0 });
      // on until a run takes nothing
      let taken = first;
      for (let run = 0; run < 8 && taken.ultra + taken.short + taken.uv + taken.mid > 0; run += 1)
        taken = await api.refreshWeather();
      expect(taken).toMatchObject({ ultra: 0, short: 0, uv: 0, mid: 0 });
      const perGrid = new Map<string, number>();
      for (const call of named("getUltraSrtNcst")) {
        const key = `${call.params.get("nx")},${call.params.get("ny")}`;
        perGrid.set(key, (perGrid.get(key) ?? 0) + 1);
      }
      expect(perGrid.size).toBe(places);
      expect([...perGrid.values()].every((count) => count === 1)).toBe(true);
      expect(await countOf(api, "forecast_short")).toBe(places);
      expect(await countOf(api, "forecast_ultra")).toBe(2 * places);
    });
  });
});

describe("weather: the rain the ultra-short-term sees", () => {
  test("weather.fresh.08: a rain seen for the next hours of a plan today is told once; when the next hour's forecast takes it back it is not told again", async () => {
    const me = await person(api, boss, "umbrella");
    await as(api, me.cookie).write("POST", "/v1/push-subscriptions", {
      id: `psb_${itemId().slice(4)}`,
      endpoint: "https://push.example.com/send/fresh",
      p256dh: device.publicKey,
      auth: device.auth,
    });
    await atKst(TODAY, "15:45", async () => {
      await choose(me.cookie);
      const planned = await as(api, me.cookie).write("POST", "/v1/plan-items", {
        id: itemId(),
        title: "러닝",
        category: "appointment",
        placement: { kind: "date", on: TODAY },
        outdoor: true,
        when: { kind: "timed", start: "18:00", end: "19:00" },
      });
      expect(planned.status).toBe(200);
      // the short-term forecast sees a dry evening; the ultra-short-term sees rain at six
      kma.weather.ultraRain.set(`${TODAY}T18`, 80);
      await api.db.prepare("DELETE FROM forecast_ultra").run();
      await api.refreshWeather();
      const notices = (await as(api, me.cookie).query("/v1/rain-notices")).body.data.items;
      expect(notices).toMatchObject([{ title: "러닝", on: TODAY, kind: "rain" }]);
      expect(await api.sendRainNotices()).toBe(1);
      expect(pushed).toHaveLength(1);
      const heard = JSON.parse(await decryptPush(pushed[0] ?? new Uint8Array(), device)) as {
        title: string;
      };
      expect(heard.title).toMatch(/'러닝'에 비 소식이 있어요\.$/);
    });
    // an hour later the forecast has taken the rain back: the line goes, and nothing more is sent
    kma.weather.ultraRain.clear();
    await atKst(TODAY, "16:45", async () => {
      await api.refreshWeather();
      expect((await as(api, me.cookie).query("/v1/rain-notices")).body.data.items).toEqual([]);
      expect(await api.sendRainNotices()).toBe(0);
      expect(pushed).toHaveLength(1);
    });
  });
});
