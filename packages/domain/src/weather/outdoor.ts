import { type OutdoorPlan, DAYTIME_FROM, DAYTIME_UNTIL, minutesOf } from "./rain.ts";
import type { WeatherHour } from "./model.ts";

/** What a plan outdoors is warned of by the weather at its time: heat, cold or ultraviolet. */
export type OutdoorCaution = "heat" | "cold" | "uv";

/** The feels-like temperature from which it is heat (the heat advisory's own), the temperature to which it is cold, and the ultraviolet index from which it is high. Values to try and change. */
export const HEAT_FEEL = 33;
export const COLD_FEEL = -12;
export const UV_HIGH = 6;

/** What is the matter at a plan's time, and the number to say. Heat and cold come before ultraviolet. */
export interface OutdoorLine {
  readonly caution: OutdoorCaution;
  readonly value: number;
}

/**
 * The line a day with a plan outdoors gets at its time: the feels-like temperature at 33° or more (heat), or at -12° or
 * less (cold), or the ultraviolet index at 6 or more, among the hours that overlap the plan. One line: heat and cold
 * before ultraviolet. Only a day the short-term forecast reaches has hours, so only it has a line. A plan with no time is
 * read from six in the morning to ten at night.
 */
export const outdoorLineOf = (
  plan: Pick<OutdoorPlan, "start" | "end">,
  hours: ReadonlyArray<WeatherHour>,
): OutdoorLine | undefined => {
  const from = plan.start === undefined ? DAYTIME_FROM : minutesOf(plan.start);
  const until =
    plan.start === undefined
      ? DAYTIME_UNTIL
      : plan.end === undefined
        ? from + 60
        : minutesOf(plan.end);
  const inside = hours.filter(
    (hour) => from < (hour.hour + hour.span) * 60 && until > hour.hour * 60,
  );
  const feels = inside.flatMap((hour) => (hour.feel === undefined ? [] : [hour.feel]));
  const hottest = feels.length === 0 ? undefined : Math.max(...feels);
  const coldest = feels.length === 0 ? undefined : Math.min(...feels);
  if (hottest !== undefined && hottest >= HEAT_FEEL)
    return { caution: "heat", value: Math.round(hottest) };
  if (coldest !== undefined && coldest <= COLD_FEEL)
    return { caution: "cold", value: Math.round(coldest) };
  const uvs = inside.flatMap((hour) => (hour.uv === undefined ? [] : [hour.uv]));
  const strongest = uvs.length === 0 ? undefined : Math.max(...uvs);
  return strongest !== undefined && strongest >= UV_HIGH
    ? { caution: "uv", value: strongest }
    : undefined;
};
