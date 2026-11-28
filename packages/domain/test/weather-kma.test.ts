import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { REGIONS, regionOf } from "../src/regions.ts";
import {
  feelShown,
  feelsLike,
  kmaItems,
  latestMidTmFc,
  latestShortBase,
  latestUvBase,
  linkZones,
  maySendAt,
  MID_LAND_ANSWERING,
  isDailyRun,
  parseMidLand,
  parseMidTa,
  parseShort,
  parseUv,
  parseZones,
} from "../src/weather/index.ts";

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");

const itemsOf = (name: string): ReadonlyArray<unknown> => {
  const read = kmaItems(fixture(name));
  if (Result.isFailure(read)) throw new Error(read.failure.message);
  return read.success;
};

/** The epoch of a Korean wall-clock time: the schedule helpers are pure functions of it. */
const kst = (day: string, time: string): number => Date.parse(`${day}T${time}:00+09:00`);

describe("what the weather service answers", () => {
  test("weather.parse.01: a short-term answer becomes hours, the highest and the lowest, and the issue it is of", () => {
    const parsed = parseShort(itemsOf("kma-short.json"));
    if (Result.isFailure(parsed)) throw new Error(parsed.failure.message);
    const { base, hours, extremes } = parsed.success;
    expect(base).toBe("2026-11-28T05");
    expect(hours[0]).toMatchObject({ on: "2026-11-28", hour: 6, span: 1, temp: 5, pty: 0 });
    expect(hours[0]?.wind).toBeCloseTo(2.1);
    expect(extremes.find((each) => each.on === "2026-11-29")).toMatchObject({ min: -2, max: 8 });
  });

  test("weather.parse.02: the ultraviolet index is the value at each third hour from the hour it was issued, and the empty tail is not a value", () => {
    const parsed = parseUv(itemsOf("kma-uv.json"));
    if (Result.isFailure(parsed)) throw new Error(parsed.failure.message);
    expect(parsed.success.base).toBe("2026-11-28T06");
    expect(parsed.success.points[0]).toEqual({ on: "2026-11-28", hour: 6, value: 0 });
    expect(
      parsed.success.points.find((point) => point.on === "2026-11-28" && point.hour === 9),
    ).toMatchObject({ value: 2 });
    // h66 to h75 are empty strings: the last point is h63
    expect(parsed.success.points).toHaveLength(22);
  });

  test("weather.parse.03: a mid-term answer is halves of the days five to seven and whole days from the eighth, with the wording", () => {
    const parsed = parseMidLand(itemsOf("kma-midland.json"), "11B00000", "202611281800");
    if (Result.isFailure(parsed)) throw new Error(parsed.failure.message);
    const { days } = parsed.success;
    expect(days.map((day) => day.on)).toEqual([
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
    ]);
    expect(days[0]?.parts).toEqual([
      { part: "am", pop: 30, text: "흐림" },
      { part: "pm", pop: 10, text: "맑음" },
    ]);
    expect(days[4]?.parts).toEqual([{ part: "day", pop: 60, text: "흐리고 비" }]);
  });

  test("weather.parse.04: a code other than normal is why nothing was taken: no data, the day's calls used, the key, or the service's own error", () => {
    const answer = (code: string): string =>
      `{"response":{"header":{"resultCode":"${code}","resultMsg":"x"}}}`;
    const reason = (code: string): string | undefined => {
      const read = kmaItems(answer(code));
      return Result.isFailure(read) ? read.failure.reason : undefined;
    };
    expect(reason("03")).toBe("no-data");
    expect(reason("22")).toBe("limit");
    expect(reason("30")).toBe("key");
    expect(reason("31")).toBe("key");
    expect(reason("32")).toBe("key");
    expect(reason("99")).toBe("error");
    const page = kmaItems("<html>gateway</html>");
    expect(Result.isFailure(page) && page.failure.reason).toBe("unreadable");
    expect(Result.isSuccess(parseMidTa([], "11B10101", "202611281800"))).toBe(false);
  });
});

describe("the feels-like temperature", () => {
  test("weather.feel.01: a winter day at 2° with a wind of 5 m/s feels like -2.4°, and it is worth saying", () => {
    const feel = feelsLike({ day: "2026-12-05", temp: 2, wind: 5, humidity: 50 });
    expect(feel).toBeCloseTo(-2.4, 1);
    expect(feelShown(2, feel ?? 2)).toBe(true);
  });

  test("weather.feel.02: a winter day at 12°, or with no wind to speak of, has none", () => {
    expect(feelsLike({ day: "2026-12-05", temp: 12, wind: 5, humidity: 50 })).toBeUndefined();
    expect(feelsLike({ day: "2026-12-05", temp: 2, wind: 1, humidity: 50 })).toBeUndefined();
    expect(feelShown(5, 4.4)).toBe(false);
  });

  test("weather.feel.03: a summer afternoon at 34° and 70% humidity feels hotter than it is", () => {
    const feel = feelsLike({ day: "2026-07-20", temp: 34, wind: 1, humidity: 70 });
    expect(feel).toBeGreaterThan(35);
    expect(
      feelsLike({ day: "2026-07-20", temp: 34, wind: 1, humidity: undefined }),
    ).toBeUndefined();
  });
});

describe("linking the region table to the forecast zones", () => {
  const zones = parseZones(itemsOf("kma-zones.json"));
  const links = linkZones(REGIONS, zones);
  const of = (code: string) => links.find((link) => link.code === code);

  test("weather.zones.01: every city, county and district is linked, and a district of Seoul is read by Seoul's zones", () => {
    expect(links).toHaveLength(REGIONS.length);
    expect(regionOf("11440")?.name).toBe("마포구");
    expect(of("11440")).toEqual({ code: "11440", taRegId: "11B10101", landRegId: "11B00000" });
  });

  test("weather.zones.02: a county by the sea that the mid-term land forecast does not answer for has no land zone, and keeps its city zone", () => {
    const ulleung = REGIONS.find((region) => region.name === "울릉군");
    const link = of(ulleung?.code ?? "");
    expect(link?.taRegId).toMatch(/^\d{2}[A-Z]\d{5}$/);
    expect(link?.landRegId).toBeUndefined();
  });

  test("weather.zones.03: a name two zones have goes to the nearer one, and what has no zone of its name goes to the nearest", () => {
    const gwangjuGyeonggi = REGIONS.find((region) => region.name === "광주시");
    const gwangjuMetro = REGIONS.find(
      (region) => region.name === "광주광역시" || region.sido === "광주광역시",
    );
    const zoneOf = (regId: string | undefined) => zones.find((zone) => zone.regId === regId);
    expect(zoneOf(of(gwangjuGyeonggi?.code ?? "")?.taRegId)?.up).not.toBe(
      zoneOf(of(gwangjuMetro?.code ?? "")?.taRegId)?.up,
    );
    // the land zones are the ten the service answers for
    for (const link of links)
      if (link.landRegId !== undefined) expect(MID_LAND_ANSWERING.has(link.landRegId)).toBe(true);
  });
});

describe("when a forecast is taken, and when a notice may go", () => {
  test("weather.schedule.01: the issue to ask for is the last one ten minutes old: the 05:00 short-term at 05:15 KST, the day before's 23:00 at 01:00", () => {
    expect(latestShortBase(kst("2026-11-28", "05:15"))).toMatchObject({
      date: "20261128",
      time: "0500",
      base: "2026-11-28T05",
    });
    expect(latestShortBase(kst("2026-11-28", "05:05"))).toMatchObject({
      date: "20261128",
      time: "0200",
    });
    expect(latestShortBase(kst("2026-11-28", "01:00"))).toMatchObject({
      date: "20261127",
      time: "2300",
    });
    expect(latestUvBase(kst("2026-11-28", "09:15"))).toMatchObject({ time: "2026112809" });
    expect(latestMidTmFc(kst("2026-11-28", "18:15"))).toBe("202611281800");
    expect(latestMidTmFc(kst("2026-11-28", "17:00"))).toBe("202611271800");
  });

  test("weather.schedule.02: a notice goes from 08:00 to 21:00 KST, and the daily work is the run of 02:15 UTC alone", () => {
    expect(maySendAt(kst("2026-11-28", "08:15"))).toBe(true);
    expect(maySendAt(kst("2026-11-28", "20:59"))).toBe(true);
    expect(maySendAt(kst("2026-11-28", "23:15"))).toBe(false);
    expect(maySendAt(kst("2026-11-28", "05:15"))).toBe(false);
    expect(isDailyRun(Date.parse("2026-11-28T02:15:00Z"))).toBe(true);
    expect(isDailyRun(Date.parse("2026-11-28T05:15:00Z"))).toBe(false);
  });
});
