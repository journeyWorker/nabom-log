import { describe, expect, test } from "vite-plus/test";
import { outdoorPlansOf } from "../src/outdoor-plans.ts";
import type { PlanItemState, SeriesState } from "../src/schedule/state.ts";
import {
  mergeShort,
  outdoorLineOf,
  type OutdoorPlan,
  type RainForecast,
  rainNoticeOf,
  rainNoticeText,
  type ShortHour,
  type WeatherHour,
  weatherDays,
} from "../src/weather/index.ts";

const SAT = "2026-11-28";
const SUN = "2026-11-29";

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
  title: "한강 산책",
  on: SUN,
  region: "11440",
  ...rest,
});

const dry: RainForecast = { hours: [], mid: [] };

describe("rain or snow expected for an outdoor plan", () => {
  test("weather.rain.01: a chance of 70% in the hours of a plan at 14:00 to 16:00 is a notice, and the same chance at 18:00 is not", () => {
    const forecast: RainForecast = {
      hours: [hour(SUN, 14, { pop: 70 }), hour(SUN, 15, { pop: 70 }), hour(SUN, 18, { pop: 70 })],
      mid: [],
    };
    expect(rainNoticeOf(plan({ start: "14:00", end: "16:00" }), forecast)).toEqual({
      on: SUN,
      kind: "rain",
      source: "short",
    });
    expect(rainNoticeOf(plan({ start: "10:00", end: "12:00" }), forecast)).toBeUndefined();
  });

  test("weather.rain.02: snow forecast in the hours is snow, and rain and snow together are both", () => {
    const snow: RainForecast = { hours: [hour(SUN, 14, { pty: 3, pop: 40 })], mid: [] };
    expect(rainNoticeOf(plan({ start: "14:00" }), snow)?.kind).toBe("snow");
    const both: RainForecast = {
      hours: [hour(SUN, 14, { pty: 1 }), hour(SUN, 15, { pty: 3 })],
      mid: [],
    };
    expect(rainNoticeOf(plan({ start: "14:00", end: "16:00" }), both)?.kind).toBe("both");
  });

  test("weather.rain.03: a plan with no time is read from 06:00 to 22:00, and an hour at night does not count", () => {
    const night: RainForecast = { hours: [hour(SUN, 3, { pop: 90 })], mid: [] };
    const day: RainForecast = { hours: [hour(SUN, 12, { pop: 90 })], mid: [] };
    expect(rainNoticeOf(plan(), night)).toBeUndefined();
    expect(rainNoticeOf(plan(), day)?.source).toBe("short");
  });

  test("weather.rain.04: where only the mid-term reaches, an afternoon plan is caught by an afternoon of rain and not by a morning of it", () => {
    const later = "2026-12-05";
    const morningRain: RainForecast = {
      hours: [],
      mid: [
        {
          on: later,
          parts: [
            { part: "am", pop: 70, text: "흐리고 비" },
            { part: "pm", pop: 20, text: "맑음" },
          ],
        },
      ],
    };
    const afternoonRain: RainForecast = {
      hours: [],
      mid: [
        {
          on: later,
          parts: [
            { part: "am", pop: 20, text: "맑음" },
            { part: "pm", pop: 30, text: "흐리고 비" },
          ],
        },
      ],
    };
    const afternoon = plan({ on: later, start: "15:00", end: "17:00" });
    expect(rainNoticeOf(afternoon, morningRain)).toBeUndefined();
    expect(rainNoticeOf(afternoon, afternoonRain)).toEqual({
      on: later,
      kind: "rain",
      source: "mid",
    });
    // a plan with no time is in both halves
    expect(rainNoticeOf(plan({ on: later }), morningRain)?.source).toBe("mid");
  });

  test("weather.rain.05: from the eighth day a whole day is read, by the chance or by the words, and the short-term forecast is trusted once it reaches the day", () => {
    const eighth = "2026-12-06";
    const words: RainForecast = {
      hours: [],
      mid: [{ on: eighth, parts: [{ part: "day", pop: 30, text: "구름많고 소나기" }] }],
    };
    expect(rainNoticeOf(plan({ on: eighth, start: "09:00" }), words)?.kind).toBe("rain");
    const reached: RainForecast = { hours: [hour(eighth, 9, { pop: 10 })], mid: words.mid };
    expect(rainNoticeOf(plan({ on: eighth, start: "09:00" }), reached)).toBeUndefined();
  });

  test("weather.rain.06: what has passed today is left out, and a plan over several days is caught by any of its days", () => {
    const forecast: RainForecast = { hours: [hour(SAT, 9, { pop: 90 })], mid: [] };
    expect(rainNoticeOf(plan({ on: SAT, start: "09:00", end: "10:00" }), forecast)).toBeDefined();
    expect(
      rainNoticeOf(plan({ on: SAT, start: "09:00", end: "10:00" }), forecast, {
        day: SAT,
        minute: 12 * 60,
      }),
    ).toBeUndefined();
    const second: RainForecast = { hours: [hour(SUN, 12, { pop: 90 })], mid: [] };
    expect(rainNoticeOf(plan({ on: SAT, through: SUN }), second)?.on).toBe(SUN);
    expect(rainNoticeOf(plan({ on: SAT }), dry)).toBeUndefined();
  });

  test("weather.rain.07: the words of a notice are the voice's: one plan asks to move it, snow says it is snowing at that time, several name the nearest and count the rest", () => {
    expect(rainNoticeText([{ title: "한강 산책", on: SAT, kind: "rain" }])).toEqual({
      title: "토요일 '한강 산책'에 비 소식이 있어요.",
      body: "다른 날로 옮길까요?",
    });
    expect(rainNoticeText([{ title: "스키", on: SUN, kind: "snow" }])).toEqual({
      title: "일요일 '스키' 시간에 눈이 온대요.",
      body: "옮길까요?",
    });
    expect(
      rainNoticeText([
        { title: "자전거", on: SUN, kind: "rain" },
        { title: "한강 산책", on: SAT, kind: "both" },
      ]),
    ).toEqual({ title: "토요일 '한강 산책' 외 1개에 비나 눈 소식이 있어요." });
    expect(rainNoticeText([])).toBeUndefined();
  });
});

describe("the line a plan outdoors gets", () => {
  const at = (on: string, h: number, rest: Partial<WeatherHour> = {}): WeatherHour => ({
    ...hour(on, h),
    span: 3,
    ...rest,
  });

  test("weather.outdoor.01: a feels-like temperature of 34° at the plan's time is heat; 33° at another time is not", () => {
    const hours = [at(SUN, 12, { feel: 34 }), at(SUN, 18, { feel: 36 })];
    expect(outdoorLineOf({ start: "12:00", end: "14:00" }, hours)).toEqual({
      caution: "heat",
      value: 34,
    });
    expect(outdoorLineOf({ start: "07:00", end: "09:00" }, hours)).toBeUndefined();
  });

  test("weather.outdoor.02: heat and cold come before ultraviolet, an index of 6 is high and 5 is not", () => {
    expect(outdoorLineOf({ start: "12:00" }, [at(SUN, 12, { feel: 34, uv: 8 })])).toEqual({
      caution: "heat",
      value: 34,
    });
    expect(outdoorLineOf({ start: "12:00" }, [at(SUN, 12, { feel: -13 })])).toEqual({
      caution: "cold",
      value: -13,
    });
    expect(outdoorLineOf({ start: "12:00" }, [at(SUN, 12, { uv: 6 })])).toEqual({
      caution: "uv",
      value: 6,
    });
    expect(outdoorLineOf({ start: "12:00" }, [at(SUN, 12, { uv: 5 })])).toBeUndefined();
  });
});

describe("the plans that are outdoors", () => {
  const item = (rest: Partial<PlanItemState>): PlanItemState => ({
    id: "itm_a",
    title: "한강 산책",
    category: "appointment",
    placement: { kind: "date", on: SUN },
    outcome: "open",
    chainRoot: "itm_a",
    outdoor: true,
    ...rest,
  });
  const base = { overrides: [], series: [], from: SAT, to: "2026-12-08" } as const;

  test("weather.outdoor.03: a plan is judged for the place it names, else the one the person lives in, and with neither it has no weather to read", () => {
    const named = item({ place: { text: "공원", region: "26110" } });
    expect(outdoorPlansOf({ ...base, items: [named], home: "11440" })[0]?.region).toBe("26110");
    expect(outdoorPlansOf({ ...base, items: [item({})], home: "11440" })[0]?.region).toBe("11440");
    expect(outdoorPlansOf({ ...base, items: [item({})], home: undefined })).toEqual([]);
  });

  test("weather.outdoor.04: only a plan marked outdoors that is still to be done counts: not one done, moved on, or not outdoors", () => {
    const items = [
      item({ id: "itm_done", outcome: "done" }),
      item({ id: "itm_moved", movedTo: { kind: "date", on: "2026-12-02" } }),
      item({ id: "itm_in" }),
    ].map((each) => {
      const { outdoor: _unused, ...rest } = each;
      return each.id === "itm_in" ? rest : each;
    });
    expect(outdoorPlansOf({ ...base, items, home: "11440" })).toEqual([]);
  });

  test("weather.outdoor.05: each day of an outdoor repeat is a plan with a key of its own, and a day taken off the outdoor mark is not", () => {
    const series: SeriesState = {
      id: "ser_a",
      title: "아침 달리기",
      category: "fixed",
      rrule: "FREQ=DAILY",
      start: "2026-11-01",
      outdoor: true,
      when: { kind: "timed", start: "07:00" },
    };
    const plans = outdoorPlansOf({
      ...base,
      items: [],
      series: [series],
      overrides: [{ seriesId: "ser_a", originalDate: SUN, outdoor: false }],
      to: "2026-11-30",
      home: "11440",
    });
    expect(plans.map((each) => each.key)).toEqual(["ser_a~2026-11-28", "ser_a~2026-11-30"]);
    expect(plans[0]).toMatchObject({ title: "아침 달리기", start: "07:00" });
  });
});

describe("the weather of the days", () => {
  test("weather.day.01: the hours of the earlier forecast that the new one no longer has stay for today, and the days before today do not", () => {
    const earlier = {
      base: "2026-11-28T05",
      hours: [hour("2026-11-27", 23), hour(SAT, 6), hour(SAT, 7), hour(SAT, 8)],
      extremes: [],
    };
    const next = { base: "2026-11-28T08", hours: [hour(SAT, 9), hour(SAT, 10)], extremes: [] };
    expect(mergeShort(earlier, next, SAT).hours.map((each) => `${each.on}T${each.hour}`)).toEqual([
      "2026-11-28T6",
      "2026-11-28T7",
      "2026-11-28T8",
      "2026-11-28T9",
      "2026-11-28T10",
    ]);
  });

  test("weather.day.02: a day the short-term forecast reaches has hours with the feels-like temperature, and one it does not reach has the mid-term's parts; a day with no forecast is not there", () => {
    const days = weatherDays({
      today: "2026-12-05",
      short: {
        base: "2026-12-05T05",
        hours: [hour("2026-12-05", 12, { temp: 2, wind: 5, humidity: 50 })],
        extremes: [{ on: "2026-12-05", min: -2, max: 4 }],
      },
      midLand: {
        regId: "11B00000",
        tmFc: "202612051800",
        days: [{ on: "2026-12-09", parts: [{ part: "pm", pop: 70, text: "흐리고 비" }] }],
      },
      midTa: {
        regId: "11B10101",
        tmFc: "202612051800",
        days: [{ on: "2026-12-09", min: 1, max: 6 }],
      },
    });
    expect(days.map((each) => `${each.on}:${each.source}`)).toEqual([
      "2026-12-05:short",
      "2026-12-09:mid",
    ]);
    expect(days[0]?.hours?.[0]?.feel).toBeCloseTo(-2.4, 1);
    expect(days[1]).toMatchObject({ min: 1, max: 6, parts: [{ part: "pm", pop: 70 }] });
    expect(weatherDays({ today: SAT })).toEqual([]);
  });
});
