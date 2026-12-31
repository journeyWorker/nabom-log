import { Fade } from "~/shared/ui/motion/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useDayStart } from "~/shared/lib/day/index.ts";
import { newsWords } from "../model/block-weather.ts";
import { useRainBands, type RainBand } from "../model/rain-bands.ts";

const DAY_MINUTES = 1440;

/** `HH:MM` of a minute of the axis; a minute past midnight is the next morning's, and the end of the day is 23:59. */
const timeOf = (minutes: number): string => {
  const at = minutes >= DAY_MINUTES ? minutes - DAY_MINUTES : Math.min(minutes, DAY_MINUTES - 1);
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
};

/** What a stretch is told as to a reader: when and which. */
const saidOf = (band: RainBand): string => {
  const what = newsWords(band.kind);
  switch (band.part) {
    case "am":
      return m.weather_band_am({ what });
    case "pm":
      return m.weather_band_pm({ what });
    case "day":
      return m.weather_band_day({ what });
    default:
      band.part satisfies undefined;
      return m.weather_band_hours({
        from: formatClock(timeOf(band.start)),
        to: formatClock(timeOf(band.end)),
        what,
      });
  }
};

/**
 * The stretches of the day with rain or snow, a thin strip beside the hours of the axis (for the day of the mid-term
 * forecast, the morning or the afternoon). It is laid in the axis's own box, the whole 24 hours, by the share of the day.
 * It takes no room and no press, and where the weather is not read it is nothing.
 */
export function RainBands({ date }: { readonly date: LocalDate }) {
  const bands = useRainBands(date);
  const start = useDayStart() * 60;
  return (
    <div data-slot="rain-bands" className="pointer-events-none absolute inset-y-0 left-12 w-1.5">
      <Fade
        face={
          bands.length > 0 &&
          bands.map(({ start, end, kind }) => `${start}-${end}-${kind}`).join(",")
        }
        className="size-full [&>div]:size-full"
      >
        {bands.map((band) => (
          <span
            key={`${band.start}-${band.kind}`}
            data-kind={band.kind}
            style={{
              top: `${((band.start - start) / DAY_MINUTES) * 100}%`,
              height: `${((band.end - band.start) / DAY_MINUTES) * 100}%`,
            }}
            className="absolute inset-x-0 rounded-full bg-notice-foreground/45"
          >
            <span className="sr-only">{saidOf(band)}</span>
          </span>
        ))}
      </Fade>
    </div>
  );
}
