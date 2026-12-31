import { Duration } from "effect";
import { addDaysTo, compareDays } from "../calendar.ts";
import { feelsLike } from "./feel.ts";
import type {
  DayExtremes,
  MidLand,
  MidTa,
  ShortForecast,
  ShortHour,
  UltraForecast,
  UltraNow,
  UvForecast,
  UvPoint,
  WeatherDay,
  WeatherHour,
  WeatherNow,
} from "./model.ts";
import { liveUltra, overlayUltra } from "./ultra.ts";

/** The days the weather is given for: today and the ten after it (the mid-term forecast reaches the tenth after the 18:00 issue). */
export const WEATHER_SPAN = Duration.days(11);

const key = (on: string, hour: number): string => `${on}T${String(hour).padStart(2, "0")}`;

/**
 * The hours of the earlier short-term forecast of a grid that the new one no longer has (the new one begins an hour after
 * it is issued), kept for today so that the hour it is now is still there; what is from before today is dropped.
 */
export const mergeShort = (
  previous: ShortForecast | undefined,
  next: ShortForecast,
  today: string,
): ShortForecast => {
  if (previous === undefined) return next;
  const first = next.hours[0];
  const kept =
    first === undefined
      ? []
      : previous.hours.filter(
          (hour) =>
            compareDays(hour.on, today) >= 0 && key(hour.on, hour.hour) < key(first.on, first.hour),
        );
  const earlier = previous.extremes.filter(
    (extreme) =>
      compareDays(extreme.on, today) >= 0 && !next.extremes.some((each) => each.on === extreme.on),
  );
  return {
    base: next.base,
    hours: [...kept, ...next.hours],
    extremes: [...earlier, ...next.extremes].toSorted((a, b) => (a.on < b.on ? -1 : 1)),
  };
};

/** The same for the ultraviolet index. */
export const mergeUv = (
  previous: UvForecast | undefined,
  next: UvForecast,
  today: string,
): UvForecast => {
  if (previous === undefined) return next;
  const first = next.points[0];
  const kept =
    first === undefined
      ? []
      : previous.points.filter(
          (point) =>
            compareDays(point.on, today) >= 0 &&
            key(point.on, point.hour) < key(first.on, first.hour),
        );
  return { base: next.base, points: [...kept, ...next.points] };
};

const issuedShort = (base: string): string => `${base}:00:00+09:00`;
/** An hourly issue as a time: the observation is made on the hour, the ultra-short-term forecast at half past it. */
const issuedUltra = (base: string, minutes: "00" | "30"): string => `${base}:${minutes}:00+09:00`;
const issuedMid = (tmFc: string): string =>
  `${tmFc.slice(0, 4)}-${tmFc.slice(4, 6)}-${tmFc.slice(6, 8)}T${tmFc.slice(8, 10)}:${tmFc.slice(10, 12)}:00+09:00`;

/** The ultraviolet index at an hour: the value of the last point at or before it, if it is within the three hours that point stands for. */
const uvAt = (points: ReadonlyArray<UvPoint>, hour: ShortHour): number | undefined => {
  const at = key(hour.on, hour.hour);
  const point = points.findLast((each) => key(each.on, each.hour) <= at);
  if (point === undefined) return undefined;
  const behind = compareDays(hour.on, point.on) * 24 + (hour.hour - point.hour);
  return behind < 3 ? point.value : undefined;
};

const extremesOf = (hours: ReadonlyArray<ShortHour>, given: DayExtremes | undefined) => {
  const temps = hours.flatMap((hour) => (hour.temp === undefined ? [] : [hour.temp]));
  const min = given?.min ?? (temps.length === 0 ? undefined : Math.min(...temps));
  const max = given?.max ?? (temps.length === 0 ? undefined : Math.max(...temps));
  return { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
};

const nowOf = (now: UltraNow): WeatherNow => {
  const feel = feelsLike({
    day: now.base.slice(0, 10),
    temp: now.temp,
    wind: now.wind,
    humidity: now.humidity,
  });
  return {
    at: issuedUltra(now.base, "00"),
    ...(now.temp === undefined ? {} : { temp: now.temp }),
    ...(feel === undefined ? {} : { feel }),
    ...(now.humidity === undefined ? {} : { humidity: now.humidity }),
    ...(now.wind === undefined ? {} : { wind: now.wind }),
    ...(now.rain === undefined ? {} : { rain: now.rain }),
    pty: now.pty,
  };
};

/**
 * The weather of the days from today to ten days after it, from what the server keeps of the forecasts of a place: a day
 * the short-term forecast reaches has its hours (with the feels-like temperature where it is worked out and the
 * ultraviolet index), the next days the mid-term forecast reaches have halves or the whole day. The observation and the
 * ultra-short-term forecast, when they are not too old (`nowMs`, when it is given), are put over the hours of the short-term
 * one (`overlayUltra`), and the observation is today's `now`. A day with no forecast is not there.
 */
export const weatherDays = (input: {
  readonly today: string;
  readonly short?: ShortForecast | undefined;
  readonly uv?: UvForecast | undefined;
  readonly midLand?: MidLand | undefined;
  readonly midTa?: MidTa | undefined;
  readonly ultraNow?: UltraNow | undefined;
  readonly ultra?: UltraForecast | undefined;
  readonly nowMs?: number | undefined;
}): ReadonlyArray<WeatherDay> => {
  const { today, short, uv, midLand, midTa } = input;
  const sources = { now: input.ultraNow, ultra: input.ultra };
  const live = input.nowMs === undefined ? sources : liveUltra(sources, input.nowMs);
  const all = overlayUltra(short?.hours ?? [], live);
  const days: Array<WeatherDay> = [];
  const span = Duration.toDays(WEATHER_SPAN);
  for (let ahead = 0; ahead < span; ahead += 1) {
    const on = addDaysTo(today, ahead);
    const hours = all.filter((hour) => hour.on === on);
    if (hours.length > 0) {
      const made: ReadonlyArray<WeatherHour> = hours.map((hour) => {
        const feel = feelsLike({
          day: hour.on,
          temp: hour.temp,
          wind: hour.wind,
          humidity: hour.humidity,
        });
        const index = uv === undefined ? undefined : uvAt(uv.points, hour);
        return {
          ...hour,
          source: hour.source ?? "short",
          ...(feel === undefined ? {} : { feel }),
          ...(index === undefined ? {} : { uv: index }),
        };
      });
      const issues = [
        ...(short === undefined ? [] : [issuedShort(short.base)]),
        ...(hours.some((hour) => hour.source === "ultra") && live.ultra !== undefined
          ? [issuedUltra(live.ultra.base, "30")]
          : []),
        ...(hours.some((hour) => hour.source === "obs") && live.now !== undefined
          ? [issuedUltra(live.now.base, "00")]
          : []),
      ];
      days.push({
        on,
        source: "short",
        // the newest of the issues the day is made of
        issued: issues.toSorted().at(-1) ?? "",
        ...extremesOf(
          hours,
          short?.extremes.find((each) => each.on === on),
        ),
        hours: made,
        ...(on === today && live.now !== undefined ? { now: nowOf(live.now) } : {}),
      });
      continue;
    }
    const land = midLand?.days.find((each) => each.on === on);
    const ta = midTa?.days.find((each) => each.on === on);
    const tmFc = midLand?.tmFc ?? midTa?.tmFc;
    if ((land !== undefined || ta !== undefined) && tmFc !== undefined)
      days.push({
        on,
        source: "mid",
        issued: issuedMid(tmFc),
        ...(ta?.min === undefined ? {} : { min: ta.min }),
        ...(ta?.max === undefined ? {} : { max: ta.max }),
        ...(land === undefined ? {} : { parts: land.parts }),
      });
  }
  // Before a person's day begins (D65) their today is yesterday, whose hours may all be gone: the measurement is theirs to
  // read all the same, so their today is there with it and no hours.
  if (live.now !== undefined && days.every((each) => each.on !== today))
    days.unshift({
      on: today,
      source: "short",
      issued: issuedUltra(live.now.base, "00"),
      hours: [],
      now: nowOf(live.now),
    });
  return days;
};
