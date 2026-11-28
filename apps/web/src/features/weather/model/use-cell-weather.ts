import { useMemo } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { RainKind } from "@nabom/domain";
import { precipOf } from "./day-view.ts";
import { useWeatherDays } from "./queries.ts";

const NONE: ReadonlyMap<LocalDate, RainKind> = new Map();

/** The days of the forecast that have rain or snow, by day: read once for the month, so a cell is drawn from what it is given. */
export const useCellWeather = (): ReadonlyMap<LocalDate, RainKind> => {
  const days = useWeatherDays();
  return useMemo(() => {
    const found = new Map<LocalDate, RainKind>();
    for (const [date, day] of days) {
      const kind = precipOf(day);
      if (kind !== undefined) found.set(date, kind);
    }
    return found.size === 0 ? NONE : found;
  }, [days]);
};
