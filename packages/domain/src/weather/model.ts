import { Schema } from "effect";
import { Day } from "../day.ts";

/** 강수형태: none 0, rain 1, rain and snow 2, snow 3, shower 4. */
export const Pty = Schema.Literals([0, 1, 2, 3, 4]);
export type Pty = typeof Pty.Type;

/** 하늘상태: clear 1, partly cloudy 3, cloudy 4. */
export const Sky = Schema.Literals([1, 3, 4]);
export type Sky = typeof Sky.Type;

const Hour24 = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 23 }));
const Percent = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }));

/**
 * One hour of the short-term forecast (단기예보) as the server keeps it: the hour it begins and how many hours the value
 * stands for (1; 3 on the days the forecast is given every third hour). `rain` and `snow` are the amount the forecast
 * writes (`1.0mm`, `30.0~50.0mm`, `1cm 미만`) and are there only when there is some.
 */
export const ShortHour = Schema.Struct({
  on: Day,
  hour: Hour24,
  span: Schema.Literals([1, 3]),
  temp: Schema.optionalKey(Schema.Finite),
  pop: Schema.optionalKey(Percent),
  pty: Pty,
  rain: Schema.optionalKey(Schema.String),
  snow: Schema.optionalKey(Schema.String),
  sky: Schema.optionalKey(Sky),
  wind: Schema.optionalKey(Schema.Finite),
  humidity: Schema.optionalKey(Percent),
  /** Which forecast gave the hour: the short-term (the absence of it in what is kept), the ultra-short-term, or what was observed. */
  source: Schema.optionalKey(Schema.Literals(["short", "ultra", "obs"])),
});
export type ShortHour = typeof ShortHour.Type;

/** The lowest and the highest temperature a forecast gives for a day (either may be missing). */
export const DayExtremes = Schema.Struct({
  on: Day,
  min: Schema.optionalKey(Schema.Finite),
  max: Schema.optionalKey(Schema.Finite),
});
export type DayExtremes = typeof DayExtremes.Type;

/**
 * What the short-term forecast of one grid (nx, ny) says. `base` is when it was issued, in Korean time: `2026-11-28T17`.
 */
export const ShortForecast = Schema.Struct({
  base: Schema.String,
  hours: Schema.Array(ShortHour),
  extremes: Schema.Array(DayExtremes),
});
export type ShortForecast = typeof ShortForecast.Type;

/**
 * What the ultra-short-term observation (초단기실황) of one grid says: the weather as it was measured at `base` (the hour, in
 * Korean time: `2026-11-28T14`). `rain` is the rain of the last hour as the service words it (none: absent).
 */
export const UltraNowBody = Schema.Struct({
  base: Schema.String,
  temp: Schema.optionalKey(Schema.Finite),
  humidity: Schema.optionalKey(Percent),
  wind: Schema.optionalKey(Schema.Finite),
  rain: Schema.optionalKey(Schema.String),
  pty: Pty,
});
export type UltraNowBody = typeof UltraNowBody.Type;

/** What is kept of an observation: what the service said, and when the server took it (a reader asks how old it is). */
export const UltraNow = Schema.Struct({ ...UltraNowBody.fields, takenAt: Schema.Finite });
export type UltraNow = typeof UltraNow.Type;

/**
 * The ultra-short-term forecast (초단기예보) of one grid: the next six hours, one by one, from the issue `base` (the hour
 * of the issue, `2026-11-28T14`, which is half past it). It has the chance of rain, unlike the observation.
 */
export const UltraForecastBody = Schema.Struct({
  base: Schema.String,
  hours: Schema.Array(ShortHour),
});
export type UltraForecastBody = typeof UltraForecastBody.Type;

export const UltraForecast = Schema.Struct({ ...UltraForecastBody.fields, takenAt: Schema.Finite });
export type UltraForecast = typeof UltraForecast.Type;

/** The ultraviolet index at an hour, standing for the three hours from it. */
export const UvPoint = Schema.Struct({ on: Day, hour: Hour24, value: Schema.Int });
export type UvPoint = typeof UvPoint.Type;

/** What the ultraviolet index of one area says; `base` is the hour it was issued, in Korean time. */
export const UvForecast = Schema.Struct({ base: Schema.String, points: Schema.Array(UvPoint) });
export type UvForecast = typeof UvForecast.Type;

/** A half of a day (`am`: midnight to noon, `pm`: noon to midnight) or the whole day, as the mid-term forecast gives it. */
export const MidPart = Schema.Struct({
  part: Schema.Literals(["am", "pm", "day"]),
  pop: Schema.optionalKey(Percent),
  text: Schema.optionalKey(Schema.String),
});
export type MidPart = typeof MidPart.Type;

export const MidLandDay = Schema.Struct({ on: Day, parts: Schema.Array(MidPart) });
export type MidLandDay = typeof MidLandDay.Type;

/** The mid-term land forecast of a zone: what it says of the days from five to ten after the day it was issued (`tmFc`, `YYYYMMDD1800`). */
export const MidLand = Schema.Struct({
  regId: Schema.String,
  tmFc: Schema.String,
  days: Schema.Array(MidLandDay),
});
export type MidLand = typeof MidLand.Type;

/** The mid-term temperatures of a zone. */
export const MidTa = Schema.Struct({
  regId: Schema.String,
  tmFc: Schema.String,
  days: Schema.Array(DayExtremes),
});
export type MidTa = typeof MidTa.Type;

/** A zone of the forecast zone list (예보구역): land (`A`), local land (`B`) or a city (`C`). */
export const Zone = Schema.Struct({
  regId: Schema.String,
  name: Schema.String,
  sp: Schema.Literals(["A", "B", "C"]),
  up: Schema.String,
  lat: Schema.Finite,
  lon: Schema.Finite,
});
export type Zone = typeof Zone.Type;

/** The zones a city, county or district of the region table is read by: the city zone (temperatures) and the land zone (rain). */
export const RegionZones = Schema.Struct({
  code: Schema.String,
  taRegId: Schema.String,
  landRegId: Schema.optionalKey(Schema.String),
});
export type RegionZones = typeof RegionZones.Type;

/** An hour as the app reads it: the forecast's own values, the feels-like temperature where it is worked out and the ultraviolet index. */
export const WeatherHour = Schema.Struct({
  ...ShortHour.fields,
  feel: Schema.optionalKey(Schema.Finite),
  uv: Schema.optionalKey(Schema.Int),
});
export type WeatherHour = typeof WeatherHour.Type;

/** The weather as it is now, measured, as the app reads it: with the feels-like temperature where it is worked out. `at` is when it was measured. */
export const WeatherNow = Schema.Struct({
  at: Schema.String,
  temp: Schema.optionalKey(Schema.Finite),
  feel: Schema.optionalKey(Schema.Finite),
  humidity: Schema.optionalKey(Percent),
  wind: Schema.optionalKey(Schema.Finite),
  rain: Schema.optionalKey(Schema.String),
  pty: Pty,
});
export type WeatherNow = typeof WeatherNow.Type;

/**
 * What the weather of a day is, from the forecast that reaches it: `short` (hours, and the lowest and the highest) or
 * `mid` (halves of the day or the whole day, and the lowest and the highest). `issued` is when the forecast was issued.
 */
export const WeatherDay = Schema.Struct({
  on: Day,
  source: Schema.Literals(["short", "mid"]),
  issued: Schema.String,
  min: Schema.optionalKey(Schema.Finite),
  max: Schema.optionalKey(Schema.Finite),
  hours: Schema.optionalKey(Schema.Array(WeatherHour)),
  /** Only on today: what was measured last, which the hours of the next six hours are then judged from. */
  now: Schema.optionalKey(WeatherNow),
  parts: Schema.optionalKey(Schema.Array(MidPart)),
});
export type WeatherDay = typeof WeatherDay.Type;
