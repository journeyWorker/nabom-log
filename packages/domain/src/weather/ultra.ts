import { Duration } from "effect";
import { addDaysTo } from "../calendar.ts";
import type { ShortHour, UltraForecast, UltraNow } from "./model.ts";
import { latestNcstBase, latestUltraBase } from "./schedule.ts";

/** How old an observation and an ultra-short-term forecast may be and still be put over the short-term forecast: older says less than the next short-term issue will. */
export const NCST_MAX_AGE = Duration.hours(2);
export const ULTRA_MAX_AGE = Duration.hours(3);

/** What is measured and what is forecast for the next hours, as the server keeps them. */
export interface UltraSources {
  readonly now?: UltraNow | undefined;
  readonly ultra?: UltraForecast | undefined;
}

/** What of them is not too old at `epochMs` to be said (the cron failing for hours must not make an old hour the weather now). */
export const liveUltra = (sources: UltraSources, epochMs: number): UltraSources => ({
  ...(sources.now !== undefined &&
  sources.now.base >= latestNcstBase(epochMs - Duration.toMillis(NCST_MAX_AGE)).base
    ? { now: sources.now }
    : {}),
  ...(sources.ultra !== undefined &&
  sources.ultra.base >= latestUltraBase(epochMs - Duration.toMillis(ULTRA_MAX_AGE)).base
    ? { ultra: sources.ultra }
    : {}),
});

const keyOf = (on: string, hour: number): string => `${on}T${String(hour).padStart(2, "0")}`;

/** The hour an observation stands for: the hour it was made on, with what a measurement has (no chance of rain, no sky). */
const observedHour = (now: UltraNow, before: ShortHour | undefined): ShortHour => ({
  on: now.base.slice(0, 10),
  hour: Number(now.base.slice(11, 13)),
  span: 1,
  ...(now.temp === undefined ? {} : { temp: now.temp }),
  pty: now.pty,
  ...(now.rain === undefined ? {} : { rain: now.rain }),
  ...(before?.sky === undefined ? {} : { sky: before.sky }),
  ...(now.wind === undefined ? {} : { wind: now.wind }),
  ...(now.humidity === undefined ? {} : { humidity: now.humidity }),
  source: "obs",
});

/**
 * The hours of the short-term forecast with the ultra-short-term ones put over them: the observation for the hour it was
 * made on, and the forecast for each of the next six hours. They are the newer and the nearer, so they win: an hour they
 * cover is theirs whole (its chance of rain, too: an observation of a dry hour is not argued with by a chance made
 * hours before), and a short-term hour of three that they touch goes. The rest of the short-term forecast stays.
 */
export const overlayUltra = (
  hours: ReadonlyArray<ShortHour>,
  sources: UltraSources,
): ReadonlyArray<ShortHour> => {
  const over = new Map<string, ShortHour>();
  const { now, ultra } = sources;
  if (now !== undefined) {
    const at = keyOf(now.base.slice(0, 10), Number(now.base.slice(11, 13)));
    over.set(
      at,
      observedHour(
        now,
        hours.find((hour) => keyOf(hour.on, hour.hour) === at),
      ),
    );
  }
  for (const hour of ultra?.hours ?? []) over.set(keyOf(hour.on, hour.hour), hour);
  if (over.size === 0) return hours;
  const touched = (hour: ShortHour): boolean =>
    Array.from({ length: hour.span }, (_none, at) => hour.hour + at).some((h) =>
      over.has(h < 24 ? keyOf(hour.on, h) : keyOf(addDaysTo(hour.on, 1), h - 24)),
    );
  return [...hours.filter((hour) => !touched(hour)), ...over.values()].toSorted((a, b) => {
    const left = keyOf(a.on, a.hour);
    const right = keyOf(b.on, b.hour);
    return left < right ? -1 : left > right ? 1 : 0;
  });
};
