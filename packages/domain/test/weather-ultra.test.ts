import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import {
  isDailyRun,
  kmaItems,
  latestNcstBase,
  latestUltraBase,
  liveUltra,
  overlayUltra,
  parseUltraFcst,
  parseUltraNcst,
  rainNoticeOf,
  type ShortHour,
  type UltraForecast,
  type UltraNow,
  weatherDays,
} from "../src/weather/index.ts";

const itemsOf = (name: string): ReadonlyArray<unknown> => {
  const read = kmaItems(readFileSync(join(import.meta.dirname, "fixtures", name), "utf8"));
  if (Result.isFailure(read)) throw new Error(read.failure.message);
  return read.success;
};

/** The epoch of a Korean wall-clock time. */
const kst = (day: string, time: string): number => Date.parse(`${day}T${time}:00+09:00`);

const DAY = "2026-11-29";

describe("what the ultra-short-term services answer", () => {
  test("weather.ultra.01: an observation is the temperature, humidity, wind, rain and type measured on the hour", () => {
    const parsed = parseUltraNcst(itemsOf("kma-ncst.json"));
    if (Result.isFailure(parsed)) throw new Error(parsed.failure.message);
    expect(parsed.success).toMatchObject({
      base: "2026-11-29T10",
      temp: 2.1,
      humidity: 46,
      pty: 0,
    });
    expect(parsed.success.wind).toBeCloseTo(1.2);
    // no rain in the last hour is not a wording of rain
    expect(parsed.success.rain).toBeUndefined();
  });

  test("weather.ultra.02: the ultra-short-term forecast is six hours one by one, with the chance of rain, from the issue's hour", () => {
    const parsed = parseUltraFcst(itemsOf("kma-ufcst.json"));
    if (Result.isFailure(parsed)) throw new Error(parsed.failure.message);
    expect(parsed.success.base).toBe("2026-11-29T10");
    expect(parsed.success.hours.map((hour) => hour.hour)).toEqual([11, 12, 13, 14, 15, 16]);
    expect(parsed.success.hours[0]).toMatchObject({ on: DAY, span: 1, pty: 0, source: "ultra" });
    expect(parsed.success.hours[0]?.pop).toBeDefined();
    expect(parsed.success.hours[0]?.sky).toBeDefined();
  });

  test("weather.ultra.03: drizzle and snow flurries are rain and snow, and an answer with no rows is no data", () => {
    const row = (category: string, value: string) => ({
      baseDate: "20261129",
      baseTime: "1000",
      category,
      obsrValue: value,
    });
    const kind = (pty: string) => {
      const parsed = parseUltraNcst([row("PTY", pty), row("RN1", "1.0")]);
      return Result.isSuccess(parsed) ? [parsed.success.pty, parsed.success.rain] : undefined;
    };
    expect(kind("5")).toEqual([1, "1.0"]);
    expect(kind("6")).toEqual([2, "1.0"]);
    expect(kind("7")).toEqual([3, "1.0"]);
    const none = parseUltraNcst([]);
    expect(Result.isFailure(none) && none.failure.reason).toBe("no-data");
    expect(Result.isFailure(parseUltraFcst([{ nope: 1 }]))).toBe(true);
  });
});

describe("when the ultra-short-term issues can be had", () => {
  test("weather.ultra.04: the observation of the hour is had forty minutes after it, and at 00:30 the last is the evening's", () => {
    expect(latestNcstBase(kst(DAY, "10:39"))).toMatchObject({
      date: "20261129",
      time: "0900",
      base: "2026-11-29T09",
    });
    expect(latestNcstBase(kst(DAY, "10:40"))).toMatchObject({
      time: "1000",
      base: "2026-11-29T10",
    });
    expect(latestNcstBase(kst(DAY, "00:30"))).toMatchObject({
      date: "20261128",
      time: "2300",
      base: "2026-11-28T23",
    });
  });

  test("weather.ultra.05: the forecast issued at half past the hour is had forty-five minutes later: 10:30's at 11:15, not at 11:14", () => {
    expect(latestUltraBase(kst(DAY, "11:14"))).toMatchObject({
      date: "20261129",
      time: "0930",
      base: "2026-11-29T09",
    });
    expect(latestUltraBase(kst(DAY, "11:15"))).toMatchObject({
      time: "1030",
      base: "2026-11-29T10",
    });
    expect(latestUltraBase(kst(DAY, "00:14"))).toMatchObject({ date: "20261128", time: "2230" });
    expect(latestUltraBase(kst(DAY, "00:15"))).toMatchObject({
      date: "20261128",
      time: "2330",
      base: "2026-11-28T23",
    });
  });

  test("weather.ultra.06: the daily work is the one run of 02:10 UTC of the ten-minute Cron, not the runs before and after it", () => {
    expect(isDailyRun(Date.parse("2026-11-29T02:10:00Z"))).toBe(true);
    expect(isDailyRun(Date.parse("2026-11-29T02:00:00Z"))).toBe(false);
    expect(isDailyRun(Date.parse("2026-11-29T02:20:00Z"))).toBe(false);
    expect(isDailyRun(Date.parse("2026-11-29T14:10:00Z"))).toBe(false);
  });
});

const short = (hour: number, rest: Partial<ShortHour> = {}, on = DAY): ShortHour => ({
  on,
  hour,
  span: 1,
  pty: 0,
  pop: 10,
  temp: 8,
  ...rest,
});
const ultraAt = (base: string, hours: ReadonlyArray<ShortHour>): UltraForecast => ({
  base,
  takenAt: 0,
  hours: hours.map((hour) => ({ ...hour, source: "ultra" as const })),
});
const observed = (rest: Partial<UltraNow> = {}): UltraNow => ({
  base: `${DAY}T10`,
  takenAt: 0,
  temp: 3,
  pty: 0,
  ...rest,
});

describe("the ultra-short-term over the short-term", () => {
  test("weather.ultra.07: an hour the observation or the forecast covers is theirs whole, a chance of rain made hours before included, and the rest stays", () => {
    const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18].map((h) => short(h, { pop: 90, pty: 1 }));
    const over = overlayUltra(hours, {
      now: observed(),
      ultra: ultraAt(
        `${DAY}T10`,
        [11, 12, 13, 14, 15, 16].map((h) => short(h, { pop: 0, temp: 5 })),
      ),
    });
    expect(over.map((hour) => `${hour.hour}:${hour.source ?? "short"}`)).toEqual([
      "10:obs",
      "11:ultra",
      "12:ultra",
      "13:ultra",
      "14:ultra",
      "15:ultra",
      "16:ultra",
      "17:short",
      "18:short",
    ]);
    // the observed hour has no chance of rain, and the short-term one's 90 percent is not carried over it
    expect(over[0]).toMatchObject({ temp: 3, pty: 0 });
    expect(over[0]?.pop).toBeUndefined();
    expect(over.find((hour) => hour.hour === 12)).toMatchObject({ pop: 0, pty: 0, temp: 5 });
    expect(over.find((hour) => hour.hour === 17)).toMatchObject({ pop: 90, pty: 1 });
  });

  test("weather.ultra.08: a short-term hour of three that the forecast touches goes, and a rain the ultra-short-term sees is a notice where the short-term saw none", () => {
    const coarse: ShortHour = { ...short(21, { pop: 10 }), span: 3 };
    const over = overlayUltra([coarse], {
      ultra: ultraAt(
        `${DAY}T18`,
        [19, 20, 21, 22, 23].map((h) => short(h, { pop: 80, pty: 1 })),
      ),
    });
    expect(over.every((hour) => hour.source === "ultra")).toBe(true);
    const plan = {
      ref: { kind: "item", id: "itm_a" },
      key: "itm_a",
      title: "산책",
      on: DAY,
      start: "20:00",
      end: "21:00",
      region: "11440",
    } as const;
    expect(rainNoticeOf(plan, { hours: [coarse], mid: [] })).toBeUndefined();
    expect(rainNoticeOf(plan, { hours: over, mid: [] })).toMatchObject({
      kind: "rain",
      source: "short",
    });
  });

  test("weather.ultra.09: an observation two issues behind and a forecast three behind are not said, a newer one is", () => {
    const sources = {
      now: observed({ base: `${DAY}T10` }),
      ultra: ultraAt(`${DAY}T10`, [short(11)]),
    };
    // the last observation that can be had at 12:30 is 11:00's: the one of 10:00 is within two hours of that
    expect(liveUltra(sources, kst(DAY, "13:30"))).toEqual(sources);
    // at 14:30 the last is 13:00's, and 10:00's is three hours behind it; the forecast of the 10:30 issue is still within three
    const later = liveUltra(sources, kst(DAY, "14:30"));
    expect(later.now).toBeUndefined();
    expect(later.ultra).toBeDefined();
    expect(liveUltra(sources, kst(DAY, "15:30"))).toEqual({});
  });

  test("weather.ultra.10: today carries what was measured, the hours say which forecast they are from, and the day is as new as the newest of them", () => {
    const days = weatherDays({
      today: DAY,
      nowMs: kst(DAY, "10:45"),
      short: {
        base: `${DAY}T08`,
        hours: [10, 11, 12].map((h) => short(h, { wind: 5, humidity: 50 })),
        extremes: [{ on: DAY, min: 1, max: 9 }],
      },
      ultraNow: observed({ temp: 2, wind: 5, humidity: 50 }),
      ultra: ultraAt(
        `${DAY}T10`,
        [11, 12, 13].map((h) => short(h, { temp: 4 })),
      ),
    });
    const today = days[0];
    expect(today?.hours?.map((hour) => hour.source)).toEqual(["obs", "ultra", "ultra", "ultra"]);
    expect(today?.now).toMatchObject({ at: `${DAY}T10:00:00+09:00`, temp: 2, pty: 0 });
    expect(today?.now?.feel).toBeCloseTo(-2.4, 1);
    // the 08:00 short-term issue, the 10:00 observation, the 10:30 ultra-short-term issue
    expect(today?.issued).toBe(`${DAY}T10:30:00+09:00`);
    expect(today).toMatchObject({ min: 1, max: 9 });
    // without the clock nothing is dropped, and without them the days are the short-term's as ever
    const plain = weatherDays({
      today: DAY,
      short: { base: `${DAY}T08`, hours: [short(10)], extremes: [] },
    });
    expect(plain[0]?.now).toBeUndefined();
    expect(plain[0]?.hours?.[0]?.source).toBe("short");
    expect(plain[0]?.issued).toBe(`${DAY}T08:00:00+09:00`);
  });
});
