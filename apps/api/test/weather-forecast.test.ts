import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { REGIONS } from "@nabom/domain";
import { signInAs, startApi, type StartedApi, testNow } from "../../../tools/test-support/api.ts";
import { as, person, TODAY } from "./support.ts";
import {
  atKst,
  countOf,
  daysFrom,
  fakeKma,
  type FakeKma,
  KMA_KEY,
  weatherOf,
} from "./weather-support.ts";

const ZONES = readFileSync(
  join(import.meta.dirname, "../../../packages/domain/test/fixtures/kma-zones.json"),
  "utf8",
);

const MAPO = "11440";
const ULLEUNG = "47940";
const day = daysFrom(TODAY);

let api: StartedApi;
let boss: string;
let kma: FakeKma;

beforeAll(async () => {
  api = await startApi({ weatherFetch: (url) => kma.fetch(url), kmaKey: KMA_KEY });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});
beforeEach(async () => {
  kma = fakeKma(ZONES, testNow);
  await api.db.batch(
    [
      "forecast_short",
      "forecast_ultra",
      "forecast_uv",
      "forecast_mid",
      "region_zones",
      "weather_settings",
    ].map((table) => api.db.prepare(`DELETE FROM ${table}`)),
  );
});

interface WeatherDay {
  on: string;
  source: "short" | "mid";
  issued: string;
  min?: number;
  max?: number;
  hours?: Array<{ hour: number; temp?: number; feel?: number; uv?: number; pop?: number }>;
  parts?: Array<{ part: string; pop?: number; text?: string }>;
}

const choose = (cookie: string, region = MAPO) =>
  as(api, cookie).write("PATCH", "/v1/profiles/me", { homeRegion: region });
const daysOf = async (cookie: string, where: unknown = {}): Promise<Array<WeatherDay>> => {
  const got = await weatherOf(api, cookie, where);
  expect(got.status).toBe(200);
  return got.body.data.items;
};
const calledServices = (): Array<string> => kma.calls.map((call) => call.service);

describe("weather: taking the forecasts", () => {
  test("weather.forecast.01: after the Cron the short-term forecast of Mapo's grid 59,127 is kept, and the key is sent once encoded", async () => {
    await atKst(TODAY, "05:15", async () => {
      await choose(boss);
      kma.calls.length = 0;
      await api.db.prepare("DELETE FROM forecast_short").run();
      const took = await api.refreshWeather();
      expect(took.short).toBe(1);
      const kept = await api.db
        .prepare("SELECT nx, ny, base FROM forecast_short")
        .all<{ nx: number; ny: number; base: string }>();
      expect(kept.results).toEqual([{ nx: 59, ny: 127, base: `${TODAY}T05` }]);
      const asked = kma.calls.find((call) => call.service === "getVilageFcst");
      expect(asked?.params.get("serviceKey")).toBe(KMA_KEY);
      expect(asked?.params.get("base_date")).toBe(TODAY.replaceAll("-", ""));
      expect(asked?.params.get("base_time")).toBe("0500");
      expect(asked?.params.get("nx")).toBe("59");
      expect(asked?.params.get("ny")).toBe("127");
    });
  });

  test("weather.forecast.02: a run that finds nothing stale asks nothing, and the next issue is taken once for everyone who lives there", async () => {
    const other = await person(api, boss, "neighbour");
    await atKst(TODAY, "05:15", async () => {
      await choose(boss);
      await choose(other.cookie);
      kma.calls.length = 0;
      expect((await api.refreshWeather()).short).toBe(0);
      expect(kma.calls).toEqual([]);
    });
    await atKst(TODAY, "08:15", async () => {
      const took = await api.refreshWeather();
      // two people in one grid: one call, not two
      expect(took.short).toBe(1);
      expect(took.uv).toBe(1);
      expect(calledServices().filter((name) => name === "getVilageFcst")).toHaveLength(1);
    });
  });

  test("weather.forecast.03: when the weather service does not answer the forecast that was kept stays, and the run does not fail", async () => {
    await atKst(TODAY, "05:15", () => choose(boss));
    const before = await daysOf(boss);
    expect(before.length).toBeGreaterThan(0);
    for (const mode of ["down", "silent", { code: "22" }, { code: "99" }] as const) {
      kma.weather.mode = mode;
      await atKst(TODAY, "08:15", async () => {
        const took = await api.refreshWeather();
        expect(took.short).toBe(0);
        expect(took.failed).toBeGreaterThan(0);
        const kept = await api.db
          .prepare("SELECT base FROM forecast_short")
          .all<{ base: string }>();
        expect(kept.results).toEqual([{ base: `${TODAY}T05` }]);
      });
    }
    expect((await daysOf(boss)).map((each) => each.on)).toEqual(before.map((each) => each.on));
  });

  test("weather.forecast.04: a service that says its day's calls are used is asked no more in that run", async () => {
    await atKst(TODAY, "05:15", () => choose(boss));
    kma.weather.mode = { code: "22" };
    kma.calls.length = 0;
    await atKst(TODAY, "08:15", () => api.refreshWeather());
    expect(kma.calls).toHaveLength(1);
  });

  test("weather.forecast.07: a service that does not answer is asked three times in a run, not once for every place", async () => {
    const grids = new Map<string, string>();
    for (const region of REGIONS)
      if (!grids.has(`${region.nx},${region.ny}`))
        grids.set(`${region.nx},${region.ny}`, region.code);
    const codes = [...grids.values()].slice(0, 6);
    for (const [at, code] of codes.entries()) {
      const who = await person(api, boss, `grid${String(at)}`);
      await atKst(TODAY, "05:15", () => choose(who.cookie, code));
    }
    await api.db.prepare("DELETE FROM forecast_short").run();
    kma.weather.mode = "down";
    kma.calls.length = 0;
    await atKst(TODAY, "08:15", () => api.refreshWeather());
    expect(kma.calls.length).toBe(3);
  });

  test("weather.forecast.05: a forecast of two pages is read whole", async () => {
    kma.weather.reach = 84;
    await atKst(TODAY, "05:15", () => choose(boss));
    const pages = kma.calls
      .filter((call) => call.service === "getVilageFcst")
      .map((call) => call.params.get("pageNo"));
    expect(pages).toEqual(["1", "2"]);
    const all = await daysOf(boss);
    expect(all.flatMap((each) => each.hours ?? []).length).toBe(84);
  });

  test("weather.forecast.06: the 18:00 mid-term forecast is kept for Seoul-Incheon-Gyeonggi's rain and Seoul's temperatures, and 'no data' is asked again by the next run", async () => {
    await atKst(TODAY, "18:05", () => choose(boss));
    await api.db.prepare("DELETE FROM forecast_mid").run();
    // the issue of 18:00 is not out yet: the service says there is no data
    kma.weather.mode = { code: "03" };
    await atKst(TODAY, "18:15", async () => {
      expect((await api.refreshWeather()).mid).toBe(0);
      expect(await countOf(api, "forecast_mid")).toBe(0);
    });
    kma.weather.mode = "normal";
    kma.calls.length = 0;
    await atKst(TODAY, "18:15", async () => {
      expect((await api.refreshWeather()).mid).toBe(2);
      const kept = await api.db
        .prepare("SELECT reg_id AS regId, kind, tm_fc AS tmFc FROM forecast_mid ORDER BY kind")
        .all<{ regId: string; kind: string; tmFc: string }>();
      expect(kept.results).toEqual([
        { regId: "11B00000", kind: "land", tmFc: `${TODAY.replaceAll("-", "")}1800` },
        { regId: "11B10101", kind: "ta", tmFc: `${TODAY.replaceAll("-", "")}1800` },
      ]);
    });
  });
});

describe("weather: the zones", () => {
  test("weather.zones.04: after the zone list is taken Mapo is linked to Seoul's temperatures and Seoul-Incheon-Gyeonggi's rain, and Ulleung has no land zone", async () => {
    await atKst(TODAY, "11:15", async () => {
      expect(await api.refreshZones()).toBe(true);
      const rows = await api.db
        .prepare(
          "SELECT code, ta_reg_id AS ta, land_reg_id AS land FROM region_zones WHERE code IN (?, ?)",
        )
        .bind(MAPO, ULLEUNG)
        .all<{ code: string; ta: string; land: string | null }>();
      expect(rows.results.find((row) => row.code === MAPO)).toMatchObject({
        ta: "11B10101",
        land: "11B00000",
      });
      expect(rows.results.find((row) => row.code === ULLEUNG)?.land).toBeNull();
      expect(await countOf(api, "region_zones")).toBe(256);
    });
  });

  test("weather.zones.05: a zone list that cannot be had keeps the links of the day before", async () => {
    await atKst(TODAY, "11:15", () => api.refreshZones());
    kma.weather.mode = "down";
    await atKst(TODAY, "11:15", async () => {
      expect(await api.refreshZones()).toBe(false);
      expect(await countOf(api, "region_zones")).toBe(256);
    });
  });
});

describe("weather: reading the days", () => {
  test("weather.day.03: choosing Mapo gives today's hours and the days after, with the feels-like temperature and the ultraviolet index", async () => {
    kma.weather.uv = 7;
    kma.weather.nowTemp = 2;
    // after six: the day of a person who has not chosen another hour has begun (D65)
    await atKst(TODAY, "06:15", async () => {
      const chosen = await choose(boss);
      expect(chosen.body.data).toEqual({ id: "me", homeRegion: MAPO, dayStart: 6 });
      const days = await daysOf(boss);
      expect(days[0]).toMatchObject({
        on: TODAY,
        source: "short",
        // the newest of the short-term issue (05:00) and the ultra-short-term one (05:30)
        issued: `${TODAY}T05:30:00+09:00`,
      });
      expect(days[0]?.min).toBe(-1);
      expect(days[0]?.max).toBe(7);
      // 2° with a wind of 5 m/s: a winter day that feels colder than it is
      // the hour it is now is what was measured
      expect(days[0]?.hours?.[0]).toMatchObject({ temp: 2, source: "obs" });
      // the ultraviolet index is issued at six: the hours from it have it
      expect(days[0]?.hours?.find((hour) => hour.hour === 7)?.uv).toBe(7);
      expect(days[0]?.hours?.[0]?.feel).toBeCloseTo(-2.4, 1);
      // the short-term hours to the third day, then the mid-term days of yesterday's 18:00 issue
      expect(days.map((each) => `${each.on}:${each.source}`)).toEqual([
        ...[0, 1, 2, 3].map((ahead) => `${day(ahead)}:short`),
        ...[4, 5, 6, 7, 8, 9].map((ahead) => `${day(ahead)}:mid`),
      ]);
    });
  });

  test("weather.day.04: after the 18:00 issue the mid-term days have halves and the lowest and highest, and a day no forecast reaches is not there", async () => {
    kma.weather.midWet.add("5Pm");
    await atKst(TODAY, "18:15", async () => {
      await choose(boss);
      const days = await daysOf(boss);
      const mid = days.find((each) => each.on === day(5));
      expect(mid).toMatchObject({ source: "mid", min: 1, max: 8 });
      expect(mid?.parts).toEqual([
        { part: "am", pop: 10, text: "맑음" },
        { part: "pm", pop: 70, text: "흐리고 비" },
      ]);
      // days four is where the short-term forecast ends and the mid-term has not begun
      expect(days.map((each) => each.on)).not.toContain(day(4));
    });
  });

  test("weather.day.05: conditions on the day and a place of one's own are read, and a place is not needed when the person has chosen theirs", async () => {
    await atKst(TODAY, "05:15", async () => {
      await choose(boss);
      const only = await daysOf(boss, { on: { $eq: day(1) } });
      expect(only.map((each) => each.on)).toEqual([day(1)]);
      // a place nobody has read yet is empty for this read and taken after it: the next read has it (a screen reads again)
      expect(await daysOf(boss, { region: { $eq: ULLEUNG } })).toEqual([]);
      await api.idle();
      const elsewhere = await daysOf(boss, { region: { $eq: ULLEUNG } });
      expect(elsewhere.length).toBeGreaterThan(0);
      expect(await countOf(api, "forecast_short")).toBe(2);
    });
  });

  test("weather.day.06: with no place chosen the list is empty and no error, and a place that is not in the table is refused", async () => {
    const stranger = await person(api, boss, "stranger");
    expect(await daysOf(stranger.cookie)).toEqual([]);
    const refused = await weatherOf(api, stranger.cookie, { region: { $eq: "99999" } });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("INPUT_INVALID");
    expect(kma.calls).toEqual([]);
  });

  test("weather.day.07: while the weather service does not answer the list is empty and the person's own plans are written and read as ever", async () => {
    kma.weather.mode = "down";
    const mine = await person(api, boss, "calm");
    await atKst(TODAY, "05:15", async () => {
      expect((await choose(mine.cookie)).status).toBe(200);
      expect(await daysOf(mine.cookie)).toEqual([]);
      const added = await as(api, mine.cookie).write("POST", "/v1/plan-items", {
        id: `itm_${"0".repeat(8)}-0000-7000-8000-${"0".repeat(12)}`,
        title: "산책",
        category: "todo",
        placement: { kind: "date", on: day(1) },
        outdoor: true,
      });
      expect(added.status).toBe(200);
    });
  });
});

describe("weather: the profile", () => {
  test("weather.profile.01: the place chosen is kept for the person and read on another device, and is nobody else's", async () => {
    const mine = await person(api, boss, "walker");
    const theirs = await person(api, boss, "reader");
    expect((await as(api, mine.cookie).get("/v1/profiles/me")).body.data).toEqual({
      id: "me",
      dayStart: 6,
    });
    await atKst(TODAY, "06:15", () => choose(mine.cookie, "26110"));
    const again = await signInAs(api.db, { id: mine.id, email: "walker@example.com" });
    expect((await as(api, again).get("/v1/profiles/me")).body.data).toEqual({
      id: "me",
      homeRegion: "26110",
      dayStart: 6,
    });
    expect((await as(api, theirs.cookie).get("/v1/profiles/me")).body.data).toEqual({
      id: "me",
      dayStart: 6,
    });
  });

  test("weather.profile.02: a place that is not a city, county or district of the table is refused, and the one before stays", async () => {
    const mine = await person(api, boss, "careful");
    await atKst(TODAY, "05:15", () => choose(mine.cookie));
    for (const homeRegion of ["99999", "1144", "서울", "11000"]) {
      const refused = await choose(mine.cookie, homeRegion);
      expect(refused.status).toBe(400);
    }
    expect((await as(api, mine.cookie).get("/v1/profiles/me")).body.data.homeRegion).toBe(MAPO);
  });

  test("weather.profile.03: nobody signed in is refused", async () => {
    expect((await as(api).get("/v1/profiles/me")).status).toBe(401);
    expect((await weatherOf(api, "")).status).toBe(401);
  });
});
