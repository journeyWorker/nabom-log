import type { LocalDate } from "~/shared/lib/dates.ts";
import { precipOf } from "../model/day-view.ts";
import { useWeatherDays } from "../model/queries.ts";
import { SnowMark, UmbrellaMark } from "./marks.tsx";

/** The mark a day of the calendar gets when the forecast says rain or snow for it (the ten days from today). It takes no room and no press. */
export function CellWeather({ date }: { readonly date: LocalDate }) {
  const day = useWeatherDays().get(date);
  const kind = day === undefined ? undefined : precipOf(day);
  if (kind === undefined) return null;
  return (
    <span
      aria-hidden
      data-slot="cell-weather"
      className="pointer-events-none absolute bottom-0.5 left-1 text-muted-foreground"
    >
      {kind === "snow" ? <SnowMark /> : <UmbrellaMark />}
    </span>
  );
}
