import { describe, expect, test } from "vite-plus/test";
import { dayNowOf, dayOf, isDawn } from "../src/day-start.ts";
import {
  type OutdoorPlan,
  type RainForecast,
  rainNoticeOf,
  type ShortHour,
  type UltraNow,
  weatherDays,
} from "../src/weather/index.ts";

/** The epoch of a Korean wall-clock time. */
const kst = (day: string, time: string): number => Date.parse(`${day}T${time}:00+09:00`);

const SAT = "2026-11-28";
const SUN = "2026-11-29";

describe("the day of a person", () => {
  test("day.start.09: the day changes at the hour it begins at: 05:59 is yesterday's and 06:00 is today's for six, midnight changes it for zero, and 23 is a day behind until the evening", () => {
    expect(dayOf(kst(SUN, "05:59"), 6)).toBe(SAT);
    expect(dayOf(kst(SUN, "06:00"), 6)).toBe(SUN);
    expect(dayOf(kst(SUN, "00:00"), 0)).toBe(SUN);
    expect(dayOf(kst(SAT, "23:59"), 0)).toBe(SAT);
    expect(dayOf(kst(SUN, "12:00"), 23)).toBe(SAT);
    expect(dayOf(kst(SUN, "23:00"), 23)).toBe(SUN);
  });

  test("day.start.10: the minute of the day counts on past midnight: 01:30 of a day that began yesterday is 1530, and a minute of the day itself is its own", () => {
    expect(dayNowOf(kst(SUN, "01:30"), 6)).toEqual({ day: SAT, minute: 1530 });
    expect(dayNowOf(kst(SUN, "07:15"), 6)).toEqual({ day: SUN, minute: 435 });
    expect(dayNowOf(kst(SUN, "01:30"), 0)).toEqual({ day: SUN, minute: 90 });
    expect(isDawn("05:59", 6)).toBe(true);
    expect(isDawn("06:00", 6)).toBe(false);
    expect(isDawn("00:00", 0)).toBe(false);
  });
});

const hour = (on: string, at: number, rest: Partial<ShortHour> = {}): ShortHour => ({
  on,
  hour: at,
  span: 1,
  pty: 0,
  pop: 10,
  ...rest,
});
const plan = (rest: Partial<OutdoorPlan> = {}): OutdoorPlan => ({
  ref: { kind: "item", id: "itm_a" },
  key: "itm_a",
  title: "달리기",
  on: SAT,
  region: "11440",
  dayStart: 6,
  ...rest,
});

describe("rain for the plans of a day that begins at a set hour", () => {
  const rainAfterMidnight: RainForecast = {
    hours: [hour(SUN, 2, { pop: 80, pty: 1 }), hour(SUN, 3, { pop: 80, pty: 1 })],
    mid: [],
  };

  test("day.start.11: a plan before the hour the day begins is the next morning's: judged by the next calendar day's forecast and named for the day it is on", () => {
    const found = rainNoticeOf(plan({ start: "02:00", end: "03:00" }), rainAfterMidnight);
    expect(found).toEqual({ on: SAT, kind: "rain", source: "short" });
    // the same time on a day that begins at midnight is that calendar day's, which is dry
    expect(
      rainNoticeOf(plan({ start: "02:00", end: "03:00", dayStart: 0 }), rainAfterMidnight),
    ).toBeUndefined();
    // a plan at six is the day's own morning
    expect(rainNoticeOf(plan({ start: "06:00", end: "07:00" }), rainAfterMidnight)).toBeUndefined();
  });

  test("day.start.12: what has passed is counted from the midnight of the person's day: at 01:30 of a day that began yesterday the 23:00 plan has passed, the 02:00 one has not", () => {
    const forecast: RainForecast = {
      hours: [hour(SAT, 23, { pop: 80, pty: 1 }), ...rainAfterMidnight.hours],
      mid: [],
    };
    const after = dayNowOf(kst(SUN, "01:30"), 6);
    expect(rainNoticeOf(plan({ start: "23:00", end: "23:30" }), forecast, after)).toBeUndefined();
    expect(rainNoticeOf(plan({ start: "02:00", end: "03:00" }), forecast, after)).toBeDefined();
    // without it the 23:00 plan is caught by the rain that did fall
    expect(rainNoticeOf(plan({ start: "23:00", end: "23:30" }), forecast)).toBeDefined();
  });
});

describe("the weather of the person's today", () => {
  test("day.start.13: with the hours of yesterday gone, yesterday is still the first day, with what is measured now and no hours", () => {
    const measured: UltraNow = { base: `${SUN}T01`, takenAt: 0, temp: 3, pty: 0 };
    const days = weatherDays({
      today: SAT,
      nowMs: kst(SUN, "01:30"),
      short: { base: `${SAT}T23`, hours: [hour(SUN, 0), hour(SUN, 1), hour(SUN, 2)], extremes: [] },
      ultraNow: measured,
    });
    expect(days.map((each) => each.on)).toEqual([SAT, SUN]);
    expect(days[0]).toMatchObject({ on: SAT, hours: [], now: { temp: 3 } });
    expect(days[1]?.now).toBeUndefined();
  });
});
