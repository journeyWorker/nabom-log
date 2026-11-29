import { WeatherSpec, contractOperations } from "@nabom/contract";
import type { WeatherDay, WeatherHour } from "@nabom/domain";
import { Result, Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { dayView, outdoorCaution, precipOf } from "~/features/weather/model/day-view.ts";
import { rainBandsOf } from "~/features/weather/model/rain-bands.ts";
import {
  profileGet,
  profilesUpdate,
  pushKeyGet,
  pushSubscriptionsCreate,
  pushSubscriptionsDelete,
  pushSubscriptionsList,
  rainNoticesDismiss,
  rainNoticesList,
  weatherDaysList,
} from "~/shared/api/operations-weather.ts";

const operations = contractOperations([WeatherSpec]);
const specOf = (name: string) => operations.find((operation) => operation.name === name);
const routeOf = (name: string, method: string) =>
  specOf(name)?.routes.find((route) => route.method === method);

describe("the web's weather operations are the contract's", () => {
  test("each read is a route of the contract", () => {
    for (const read of [
      weatherDaysList,
      profileGet,
      pushSubscriptionsList,
      rainNoticesList,
      pushKeyGet,
    ])
      expect(routeOf(read.name, read.method), read.name).toBeDefined();
    expect(routeOf(weatherDaysList.name, "QUERY")?.path).toBe("/v1/weather-days");
    expect(routeOf(profileGet.name, "GET")?.path).toBe("/v1/profiles/{id}");
    expect(profileGet.path()).toBe("/v1/profiles/me");
  });

  const PSB = "psb_01930000-0000-7000-8000-000000000001";
  const inputs = [
    [profilesUpdate, { id: "me", homeRegion: "11440" }],
    [
      pushSubscriptionsCreate,
      {
        id: PSB,
        endpoint: "https://push.example.test/a",
        p256dh:
          "BJnP977IHoXkuG1dDyTS7_wAjLoQblLikhgfsaNpso9KMVauS68_Lcbmx97SdSUnrmibhdnyRYCNRJyHBTOWgeE",
        auth: "abcdefghijklmnopqrstuv",
      },
    ],
    [pushSubscriptionsDelete, { id: PSB }],
    [rainNoticesDismiss, { id: "itm_01930000-0000-7000-8000-000000000002" }],
  ] as const;

  for (const [write, input] of inputs) {
    test(`${write.name}: the method, the path and the body`, () => {
      const route = specOf(write.name)?.routes[0];
      expect(route?.method).toBe(write.method);
      const path = (route?.path ?? "").replace("{id}", encodeURIComponent(input.id));
      expect(write.path(input as never)).toBe(path);
      const wire: object = JSON.parse(JSON.stringify(write.body?.(input as never) ?? {}));
      const decoded = Schema.decodeUnknownResult(specOf(write.name)?.spec.input ?? Schema.Never)(
        { ...wire, id: input.id },
        { onExcessProperty: "error" },
      );
      expect(Result.isSuccess(decoded)).toBe(true);
    });
  }
});

const hour = (at: number, extra: Partial<WeatherHour> = {}): WeatherHour => ({
  on: "2026-11-29",
  hour: at,
  span: 1,
  pty: 0,
  ...extra,
});
const shortDay = (
  hours: ReadonlyArray<WeatherHour>,
  extra: Partial<WeatherDay> = {},
): WeatherDay => ({
  on: "2026-11-29",
  source: "short",
  issued: "2026-11-29T05",
  hours,
  ...extra,
});

describe("what the date line says of a day", () => {
  test("today: the temperature now, the feels-like only when it differs by 2 degrees, the rain that begins", () => {
    const day = shortDay([
      hour(14, { temp: 5, feel: 1.2 }),
      hour(15, { temp: 4, pty: 1 }),
      hour(16, { temp: 4 }),
    ]);
    expect(dayView(day, true, 14)).toMatchObject({ headline: "5° 체감 1°", detail: "3시부터 비" });
    expect(dayView(shortDay([hour(14, { temp: 5, feel: 4.2 })]), true, 14)?.headline).toBe("5°");
  });

  test("weather.web.20: what was measured is today's now: its temperature and feels-like, and rain now is said first", () => {
    const day = shortDay([hour(14, { temp: 5, feel: 4.8 }), hour(17, { temp: 4, pty: 3 })], {
      now: { at: "2026-11-29T14:00:00+09:00", temp: 8, feel: 3.1, pty: 0 },
    });
    expect(dayView(day, true, 14)).toMatchObject({ headline: "8° 체감 3°", detail: "5시부터 눈" });
    const wet = shortDay([hour(14, { temp: 5 })], {
      now: { at: "2026-11-29T14:00:00+09:00", temp: 7, pty: 1 },
    });
    expect(dayView(wet, true, 14)).toMatchObject({ headline: "7°", detail: "지금 비" });
    // no observation: the hour of the forecast, as before; another day never reads the observation
    expect(dayView(shortDay([hour(14, { temp: 5 })]), true, 14)?.headline).toBe("5°");
    expect(dayView({ ...day, min: 1, max: 9 }, false, 14)?.headline).toBe("1° / 9°");
  });

  test("the ultraviolet is said when it is high in what is left of the day and nothing wet comes", () => {
    const day = shortDay([hour(10, { temp: 5, uv: 7 }), hour(15, { temp: 6, uv: 3, sky: 1 })]);
    expect(dayView(day, true, 9)?.detail).toBe("자외선 주의");
    expect(dayView(day, true, 12)?.detail).toBe("맑음");
    const low = shortDay([hour(12, { temp: 5, uv: 5, sky: 3 })]);
    expect(dayView(low, true, 9)?.detail).toBe("구름많음");
  });

  test("another day: the lowest and the highest, then the sky; a day of the mid-term forecast: its words", () => {
    const day = shortDay([hour(13, { sky: 3 })], { min: 3, max: 16 });
    expect(dayView(day, false, 9)).toMatchObject({ headline: "3° / 16°", detail: "구름많음" });
    const mid: WeatherDay = {
      on: "2026-12-05",
      source: "mid",
      issued: "2026-11-28T18",
      min: 4,
      max: 10,
      parts: [
        { part: "am", pop: 20, text: "맑음" },
        { part: "pm", pop: 70, text: "흐리고 비" },
      ],
    };
    expect(dayView(mid, false, 9)).toMatchObject({ headline: "4° / 10°", detail: "흐리고 비" });
  });

  test("a day with no number is no line", () => {
    expect(dayView(shortDay([hour(12, { sky: 1 })]), false, 9)).toBeUndefined();
  });
});

describe("the marks of the calendar and the line of an outdoor plan", () => {
  test("rain, snow or both for a day the short-term forecast reaches; a dry day has none", () => {
    expect(precipOf(shortDay([hour(9, { pty: 1 })]))).toBe("rain");
    expect(precipOf(shortDay([hour(9, { pty: 3 })]))).toBe("snow");
    expect(precipOf(shortDay([hour(9, { pty: 1 }), hour(12, { pty: 3 })]))).toBe("both");
    expect(precipOf(shortDay([hour(9, { pop: 70 })]))).toBe("rain");
    expect(precipOf(shortDay([hour(9, { pop: 30 })]))).toBeUndefined();
  });

  test("a day of the mid-term forecast is wet by the chance or by its words", () => {
    const mid = (text: string, pop: number): WeatherDay => ({
      on: "2026-12-05",
      source: "mid",
      issued: "2026-11-28T18",
      parts: [{ part: "pm", pop, text }],
    });
    expect(precipOf(mid("흐리고 비", 40))).toBe("rain");
    expect(precipOf(mid("맑음", 70))).toBe("rain");
    expect(precipOf(mid("흐리고 눈", 20))).toBe("snow");
    expect(precipOf(mid("맑음", 20))).toBeUndefined();
  });

  test("heat, cold and ultraviolet are read at the plan's time only, and only from the short-term forecast", () => {
    const day = shortDay([
      hour(9, { feel: 34, uv: 7 }),
      hour(15, { feel: 20, uv: 7 }),
      hour(20, { feel: 18, uv: 1 }),
    ]);
    expect(outdoorCaution({ start: "09:00", end: "10:00" }, day)).toEqual({
      caution: "heat",
      value: 34,
    });
    expect(outdoorCaution({ start: "15:00", end: "16:00" }, day)).toEqual({
      caution: "uv",
      value: 7,
    });
    expect(outdoorCaution({ start: "20:00", end: "21:00" }, day)).toBeUndefined();
    expect(
      outdoorCaution({}, { on: "2026-12-05", source: "mid", issued: "x", parts: [] }),
    ).toBeUndefined();
  });
});

describe("the wet stretches of the axis", () => {
  test("hours that follow each other with the same kind are one stretch; a dry hour breaks it", () => {
    const day = shortDay([
      hour(9, { pty: 1, span: 3 }),
      hour(12, { pty: 1, span: 3 }),
      hour(15, { pty: 0, span: 3 }),
      hour(18, { pty: 3, span: 3 }),
    ]);
    expect(rainBandsOf(day)).toEqual([
      { start: 540, end: 900, kind: "rain" },
      { start: 1080, end: 1260, kind: "snow" },
    ]);
  });

  test("a day of the mid-term forecast is its wet half, or the whole day from the eighth", () => {
    const base = { on: "2026-12-05", source: "mid", issued: "x" } as const;
    expect(
      rainBandsOf({
        ...base,
        parts: [
          { part: "am", pop: 10, text: "맑음" },
          { part: "pm", pop: 70, text: "흐리고 비" },
        ],
      }),
    ).toEqual([{ start: 720, end: 1440, kind: "rain", part: "pm" }]);
    expect(rainBandsOf({ ...base, parts: [{ part: "day", pop: 30, text: "흐리고 눈" }] })).toEqual([
      { start: 0, end: 1440, kind: "snow", part: "day" },
    ]);
  });
});
