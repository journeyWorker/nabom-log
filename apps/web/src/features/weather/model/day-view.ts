/**
 * What the weather of a day says, in the few words a screen has for it. The numbers are the server's (`weather-days`:
 * the feels-like temperature and the ultraviolet index are worked out there); this only chooses and words them. The rules
 * are the brief's `weather-rain` F3 and F9, and the notice's words are the domain's (`rainNoticeText`).
 */
import {
  feelShown,
  isDawn,
  joinKinds,
  midKind,
  outdoorLineOf,
  shortKind,
  UV_HIGH,
  type MidPart,
  type OutdoorLine,
  type RainKind,
  type WeatherDay,
  type WeatherHour,
} from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { addDays, type LocalDate } from "~/shared/lib/dates.ts";

const NO_HOURS: ReadonlyArray<WeatherHour> = [];

/** The hour that holds `nowHour`: the one whose forecast stands for it (an hour, or three of them); the nearest before it when none does. */
const hourAt = (hours: ReadonlyArray<WeatherHour>, nowHour: number): WeatherHour | undefined =>
  hours.find((hour) => hour.hour <= nowHour && nowHour < hour.hour + hour.span) ??
  hours.findLast((hour) => hour.hour <= nowHour) ??
  hours[0];

const precipWord = (pty: number): string =>
  pty === 3
    ? m.weather_snow()
    : pty === 2
      ? m.weather_sleet()
      : pty === 4
        ? m.weather_shower()
        : m.weather_rain();

const skyWord = (sky: number | undefined): string | undefined =>
  sky === 1
    ? m.weather_sky_clear()
    : sky === 3
      ? m.weather_sky_partly()
      : sky === 4
        ? m.weather_sky_cloudy()
        : undefined;

/** `3시부터 비`, `저녁에 눈`, `지금 비`: when the first rain or snow of the rest of the day begins. */
const precipPhrase = (hours: ReadonlyArray<WeatherHour>, nowHour: number): string | undefined => {
  const first = hours.find((hour) => hour.pty !== 0 && hour.hour + hour.span > nowHour);
  if (first === undefined) return undefined;
  const word = precipWord(first.pty);
  if (first.hour <= nowHour) return m.weather_now_precip({ word });
  if (first.hour >= 18) return m.weather_evening_precip({ word });
  if (first.hour < 6) return m.weather_dawn_precip({ word });
  return m.weather_from_precip({ hour: first.hour % 12 === 0 ? 12 : first.hour % 12, word });
};

/** The lowest and the highest of the day: the forecast's own, or the extremes of its hours. */
const extremesOf = (
  day: WeatherDay,
  hours: ReadonlyArray<WeatherHour>,
): { readonly min?: number; readonly max?: number } => {
  const temps = hours.flatMap((hour) => (hour.temp === undefined ? [] : [hour.temp]));
  const min = day.min ?? (temps.length === 0 ? undefined : Math.min(...temps));
  const max = day.max ?? (temps.length === 0 ? undefined : Math.max(...temps));
  return { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
};

/** The word of the day's sky, at noon: the hour that is nearest to it. */
const daySky = (hours: ReadonlyArray<WeatherHour>): string | undefined => {
  const around = hours
    .filter((hour) => hour.sky !== undefined)
    .toSorted((a, b) => Math.abs(a.hour - 13) - Math.abs(b.hour - 13))[0];
  return skyWord(around?.sky);
};

/** What the mid-term forecast says of the day: the part that is wet when one is, else the afternoon's (or the day's) words. */
const midText = (parts: ReadonlyArray<MidPart>): string | undefined => {
  const wet = parts.find((part) => midKind(part) !== undefined);
  const chosen = wet ?? parts.find((part) => part.part !== "am") ?? parts[0];
  return chosen?.text;
};

/** Whether the ultraviolet index reaches the high one in the part of the day that is left. */
const uvCaution = (hours: ReadonlyArray<WeatherHour>, nowHour: number): boolean =>
  hours.some(
    (hour) => hour.uv !== undefined && hour.uv >= UV_HIGH && hour.hour + hour.span > nowHour,
  );

/** The day's weather as the date line holds it: two short lines, and the whole of it as one sentence for a reader. */
export interface DayWeatherView {
  readonly headline: string;
  readonly detail: string | undefined;
  readonly whole: string;
}

/**
 * Today: `5° 체감 1°` over `저녁에 눈` (the temperature and the feels-like are what was measured last when the server has it,
 * and rain or snow now, as measured, is said first: `지금 비`); another day the forecast reaches: `3° / 16°` over `구름많음`; a day of the mid-term
 * forecast: `4° / 10°` over `흐리고 비`. The second line is the rain or snow when there is some, else `자외선 주의` when the
 * index is high in what is left of the day, else the sky. A day with no number to say is nothing.
 */
export const dayView = (
  day: WeatherDay,
  isToday: boolean,
  nowHour: number,
): DayWeatherView | undefined => {
  const hours = day.hours ?? NO_HOURS;
  const { min, max } = extremesOf(day, hours);
  const range =
    min !== undefined && max !== undefined
      ? m.weather_range({ min: Math.round(min), max: Math.round(max) })
      : undefined;
  /* today's now is what was measured last when the server has it (`day.now`), else the hour of the forecast that holds it */
  const measured = isToday ? day.now : undefined;
  const hourNow = isToday ? hourAt(hours, nowHour) : undefined;
  const temp = measured?.temp ?? hourNow?.temp;
  const nowFeel = measured?.temp === undefined ? hourNow?.feel : measured.feel;
  const feel =
    temp !== undefined && nowFeel !== undefined && feelShown(temp, nowFeel)
      ? Math.round(nowFeel)
      : undefined;
  const headline =
    temp === undefined
      ? range
      : feel === undefined
        ? m.weather_now({ temp: Math.round(temp) })
        : m.weather_now_feel({ temp: Math.round(temp), feel });
  if (headline === undefined) return undefined;
  const from = isToday ? nowHour : 0;
  const caution = day.source === "short" && uvCaution(hours, from);
  const detail =
    day.source === "mid"
      ? midText(day.parts ?? [])
      : ((measured !== undefined && measured.pty !== 0
          ? m.weather_now_precip({ word: precipWord(measured.pty) })
          : undefined) ??
        precipPhrase(hours, from) ??
        (caution ? m.weather_uv_caution() : undefined) ??
        daySky(hours));
  const whole = [
    headline,
    detail,
    caution && detail !== m.weather_uv_caution() ? m.weather_uv_caution() : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(" · ");
  return { headline, detail, whole };
};

/** What the calendar marks a day with: the kind of rain or snow the forecast says for it, if it says one (the rule of the notices). */
export const precipOf = (day: WeatherDay): RainKind | undefined =>
  day.source === "short"
    ? joinKinds((day.hours ?? NO_HOURS).flatMap((hour) => shortKind(hour) ?? []))
    : joinKinds((day.parts ?? []).flatMap((part) => midKind(part) ?? []));

/** Where the day's marks start: the plan's time that a line is read for. */
export interface OutdoorWhen {
  readonly start?: string;
  readonly end?: string;
}

/**
 * The calendar day whose forecast an outdoor plan at `start` on `on` is read from: a time before the hour the person's day
 * begins is the next morning's, so it is read on the next calendar day (as `rainNoticeOf` does), though the plan stays on `on`.
 */
export const forecastDayOf = (
  on: LocalDate,
  start: string | undefined,
  dayStart: number,
): LocalDate => (start !== undefined && isDawn(start, dayStart) ? addDays(on, 1) : on);

/** The heat, cold or ultraviolet that an outdoor plan has at its time, from the hours of its day. */
export const outdoorCaution = (
  when: OutdoorWhen,
  day: WeatherDay | undefined,
): OutdoorLine | undefined =>
  day === undefined || day.source !== "short" || day.hours === undefined
    ? undefined
    : outdoorLineOf(when, day.hours);

/** The line of the plan, in the words of the app: what is the matter at its time and what to bring. */
export const outdoorSaid = (title: string, line: OutdoorLine): string =>
  line.caution === "heat"
    ? m.weather_outdoor_heat({ title, value: line.value })
    : line.caution === "cold"
      ? m.weather_outdoor_cold({ title, value: line.value })
      : m.weather_outdoor_uv({ title });
