import { Link } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { dayView } from "../model/day-view.ts";
import { useKoreanHour } from "../model/use-hour.ts";
import { useHomeRegion } from "../model/use-home-region.ts";
import { Skeleton } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useWeatherDays, useWeatherWaiting } from "../model/queries.ts";

/**
 * What goes in the weather's own line of the date line (24px, held whether or not there is anything in it): the
 * temperature and, beside it, the rain, the ultraviolet or the sky. While the weather of a place just chosen is read the place holds
 * a quiet mark of the same size (what comes replaces it in place, so only its words change). Where the weather is not read,
 * or does not reach the day, it is nothing. A weather that cannot be read says nothing of itself.
 */
export function DayWeather({ date }: { readonly date: LocalDate }) {
  const days = useWeatherDays();
  const waiting = useWeatherWaiting();
  const hour = useKoreanHour();
  const day = days.get(date);
  const view = day === undefined ? undefined : dayView(day, date === todayOf(), hour);
  return (
    <Fade face={view !== undefined ? "weather" : day === undefined && waiting && "pending"}>
      {view !== undefined ? (
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="sr-only">{view.whole}</span>
          <span aria-hidden className="tabular text-label font-bold whitespace-nowrap">
            {view.headline}
          </span>
          {view.detail !== undefined && (
            <span aria-hidden className="min-w-0 truncate text-caption text-muted-foreground">
              {view.detail}
            </span>
          )}
        </p>
      ) : (
        <Skeleton aria-hidden data-slot="weather-waiting" className="h-5 w-16 rounded-chip" />
      )}
    </Fade>
  );
}

/**
 * `날씨 볼 동네 고르기`, in the weather's own line, 14px on one line, when no place is chosen (it is nothing until the
 * profile is read, and in a line of the weather's own height, so its coming moves nothing). The press target is the 44px
 * of every target, laid over the line's 24px.
 */
export function PickRegion() {
  const home = useHomeRegion();
  const shown = home.loaded && home.region === undefined;
  return (
    <Fade inline face={shown && "pick"}>
      <Link
        to="/settings/weather/region"
        className="-my-2.5 flex h-11 shrink-0 items-center rounded-chip text-label font-medium whitespace-nowrap text-primary-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {m.weather_pick_region()}
      </Link>
    </Fade>
  );
}
