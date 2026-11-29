import { Link } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { dayView } from "../model/day-view.ts";
import { useKoreanHour } from "../model/use-hour.ts";
import { useHomeRegion } from "../model/use-home-region.ts";
import { useWeatherDays } from "../model/queries.ts";

/**
 * What goes in the weather place of the date line (88px by 32px, held whether or not there is anything in it): the
 * temperature over the rain, the ultraviolet or the sky. Before a place is chosen it is `날씨 볼 동네 고르기` (two lines in the place that is held); where the weather
 * is not read, or does not reach the day, it is nothing. A weather that cannot be read says nothing of itself.
 */
export function DayWeather({ date }: { readonly date: LocalDate }) {
  const days = useWeatherDays();
  const home = useHomeRegion();
  const hour = useKoreanHour();
  const day = days.get(date);
  if (day === undefined) {
    return home.loaded && home.region === undefined ? (
      <Link
        to="/settings/weather/region"
        className="flex min-h-target items-center rounded-chip text-right text-caption leading-4 font-medium text-primary-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {m.weather_pick_region()}
      </Link>
    ) : null;
  }
  const view = dayView(day, date === todayOf(), hour);
  if (view === undefined) return null;
  return (
    <p className="flex min-w-0 flex-col items-end text-right">
      <span className="sr-only">{view.whole}</span>
      <span aria-hidden className="tabular text-label leading-4 font-bold whitespace-nowrap">
        {view.headline}
      </span>
      {view.detail !== undefined && (
        <span
          aria-hidden
          className="max-w-full truncate text-caption leading-4 text-muted-foreground"
        >
          {view.detail}
        </span>
      )}
    </p>
  );
}
