import { useMemo } from "react";
import { midKind, shortKind, type RainKind, type WeatherDay } from "@nabom/domain";
import { addDays, type LocalDate } from "~/shared/lib/dates.ts";
import { useDayStart } from "~/shared/lib/day/index.ts";
import { useWeatherDays } from "./queries.ts";

/** A stretch of the day with rain or snow, in minutes since midnight; the mid-term forecast gives halves of the day (`part`). */
export interface RainBand {
  readonly start: number;
  readonly end: number;
  readonly kind: RainKind;
  readonly part?: "am" | "pm" | "day";
}

const PARTS = { am: [0, 720], pm: [720, 1440], day: [0, 1440] } as const;

const NONE: ReadonlyArray<RainBand> = [];

/** The wet stretches of a day by the rule of the notices: hours of the short-term forecast (joined when they follow each other with the same kind), halves of the day of the mid-term one. */
export const rainBandsOf = (day: WeatherDay): ReadonlyArray<RainBand> => {
  if (day.source === "mid")
    return (day.parts ?? []).flatMap((part) => {
      const kind = midKind(part);
      const [start, end] = PARTS[part.part];
      return kind === undefined ? [] : [{ start, end, kind, part: part.part }];
    });
  const bands: Array<RainBand> = [];
  for (const hour of (day.hours ?? []).toSorted((a, b) => a.hour - b.hour)) {
    const kind = shortKind(hour);
    if (kind === undefined) continue;
    const start = hour.hour * 60;
    const end = (hour.hour + hour.span) * 60;
    const last = bands.at(-1);
    if (last !== undefined && last.kind === kind && last.end === start)
      bands[bands.length - 1] = { ...last, end };
    else bands.push({ start, end, kind });
  }
  return bands;
};

/**
 * The wet stretches of the day the axis is of, in the axis's own minutes (from the hour the day begins at, a day long; the
 * ones past 1440 are the next morning's): the part of the day's own from that hour on, and the part of the next day's
 * before it. None where the weather does not reach or is not read.
 */
export const useRainBands = (date: LocalDate): ReadonlyArray<RainBand> => {
  const days = useWeatherDays();
  const start = useDayStart() * 60;
  const day = days.get(date);
  const next = days.get(addDays(date, 1));
  return useMemo(() => {
    const own = day === undefined ? NONE : rainBandsOf(day);
    const dawn = next === undefined || start === 0 ? NONE : rainBandsOf(next);
    return [
      ...own
        .filter((band) => band.end > start)
        .map((band) => ({ ...band, start: Math.max(band.start, start) })),
      ...dawn
        .filter((band) => band.start < start)
        .map((band) => ({
          ...band,
          start: band.start + 1440,
          end: Math.min(band.end, start) + 1440,
        })),
    ];
  }, [day, next, start]);
};
