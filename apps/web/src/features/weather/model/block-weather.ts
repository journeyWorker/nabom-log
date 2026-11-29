import { useMemo } from "react";
import type { OutdoorLine, RainKind } from "@nabom/domain";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { RainNotice } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { dayStartHour } from "~/shared/lib/day/index.ts";
import { forecastDayOf, outdoorCaution } from "./day-view.ts";
import { useRainNotices, useWeatherDays } from "./queries.ts";

/** `비 소식`, `눈 소식`, `비나 눈 소식`: what a day or a plan with rain or snow is told as. */
export const newsWords = (kind: RainKind): string =>
  kind === "rain"
    ? m.weather_news_rain()
    : kind === "snow"
      ? m.weather_news_snow()
      : m.weather_news_both();

/** Whether a notice is about the plan a row is: the item itself, or the day of the repeat. */
const isAbout = (notice: RainNotice, entry: Entry): boolean =>
  notice.plan.kind === "item"
    ? entry.ref.kind === "item" && entry.ref.id === notice.plan.id
    : entry.ref.kind === "occurrence" &&
      entry.ref.seriesId === notice.plan.seriesId &&
      entry.ref.date === notice.plan.date;

/** What a block of an outdoor plan says of the weather at its time. */
export interface BlockWeather {
  /** The rain or snow expected for the plan: the umbrella stays whether or not its line was left where it is. */
  readonly news: RainKind | undefined;
  /** The heat, cold or ultraviolet at the plan's time (the short-term forecast reaches only the days near). */
  readonly caution: OutdoorLine | undefined;
}

const NOTHING: BlockWeather = { news: undefined, caution: undefined };

/** The small words and the umbrella on the block of an outdoor plan; a plan that is not outdoors has none. */
export const useBlockWeather = (entry: Entry): BlockWeather => {
  const notices = useRainNotices();
  const days = useWeatherDays();
  return useMemo(() => {
    if (entry.outdoor !== true) return NOTHING;
    const news = notices.find((notice) => isAbout(notice, entry))?.kind;
    const caution = outdoorCaution(
      entry.when?.kind === "timed"
        ? {
            start: entry.when.start,
            ...(entry.when.end === undefined ? {} : { end: entry.when.end }),
          }
        : {},
      days.get(
        forecastDayOf(
          entry.on,
          entry.when?.kind === "timed" ? entry.when.start : undefined,
          dayStartHour(),
        ),
      ),
    );
    return { news, caution };
  }, [entry, notices, days]);
};

/** `체감 34°`, `체감 -13°` or `자외선 높음`. */
export const cautionWords = (line: OutdoorLine): string =>
  line.caution === "uv" ? m.weather_block_uv() : m.weather_block_feel({ value: line.value });
