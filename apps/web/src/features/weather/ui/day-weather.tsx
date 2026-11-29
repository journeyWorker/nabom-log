import { Link } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { dayView } from "../model/day-view.ts";
import { useKoreanHour } from "../model/use-hour.ts";
import { useHomeRegion } from "../model/use-home-region.ts";
import { Skeleton } from "~/shared/ui/index.ts";
import { useWeatherDays, useWeatherWaiting } from "../model/queries.ts";

/**
 * What goes in the weather place of the date line (88px by 32px, held whether or not there is anything in it): the
 * temperature over the rain, the ultraviolet or the sky. While the weather of a place just chosen is read the place holds
 * a quiet mark of the same size (what comes replaces it in place, so only its words change). Where the weather is not read,
 * or does not reach the day, it is nothing. A weather that cannot be read says nothing of itself.
 */
export function DayWeather({ date }: { readonly date: LocalDate }) {
  const days = useWeatherDays();
  const waiting = useWeatherWaiting();
  const hour = useKoreanHour();
  const day = days.get(date);
  if (day === undefined)
    return waiting ? (
      <Skeleton aria-hidden data-slot="weather-waiting" className="h-8 w-16 rounded-chip" />
    ) : null;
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

/**
 * `날씨 볼 동네 고르기`, in the line of the day's summary at its right end, 14px on one line, when no place is chosen (it
 * is nothing until the profile is read, and in a line of its own height, so its coming moves nothing but the summary's
 * room). The press target is the 44px of every target, laid over the line's 20px.
 */
export function PickRegion() {
  const home = useHomeRegion();
  if (!home.loaded || home.region !== undefined) return null;
  return (
    <Link
      to="/settings/weather/region"
      className="-my-3 ml-auto flex h-11 shrink-0 items-center rounded-chip text-label font-medium whitespace-nowrap text-primary-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {m.weather_pick_region()}
    </Link>
  );
}
