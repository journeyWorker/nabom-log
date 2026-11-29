import { addDaysTo, spanDays } from "../calendar.ts";
import { isDawn } from "../day-start.ts";
import type { MidLandDay, MidPart, ShortHour } from "./model.ts";

/** What a rain notice is about: rain, snow, or either (rain and snow, or a forecast that says both). */
export type RainKind = "rain" | "snow" | "both";

/** From which chance of rain a forecast counts: 60 percent. A value to try and change. */
export const POP_NOTICE = 60;
/** The hours of a day a plan with no time is taken to be in: from six in the morning to ten at night. */
export const DAYTIME_FROM = 6 * 60;
export const DAYTIME_UNTIL = 22 * 60;

/** Which plan: a plan item, or one day of a repeat. */
export type PlanRef =
  | { readonly kind: "item"; readonly id: string }
  | { readonly kind: "occurrence"; readonly seriesId: string; readonly date: string };

/** A plan marked outdoors, as the notice is judged: where and when, and what it is called. */
export interface OutdoorPlan {
  readonly ref: PlanRef;
  /** What the plan is known by: the id of the plan item, or `<series id>~<day>` for a day of a repeat. */
  readonly key: string;
  readonly title: string;
  readonly on: string;
  /** The last day of a plan over several days. */
  readonly through?: string;
  /** The time, `HH:MM`; none for a plan that is all day or over several days. */
  readonly start?: string;
  readonly end?: string;
  /** The city, county or district its forecast is read for. */
  readonly region: string;
  /** The hour the person's day begins at (D65): a time before it is the next morning's, so its forecast is the next calendar day's. */
  readonly dayStart?: number;
}

/** The forecast a notice is judged against: every hour of the short-term forecast and every day of the mid-term one. */
export interface RainForecast {
  readonly hours: ReadonlyArray<ShortHour>;
  readonly mid: ReadonlyArray<MidLandDay>;
}

/** Rain or snow expected for a plan: on which day, which kind, and by which forecast (the mid-term is looked at again as the short-term reaches the day). */
export interface RainNotice {
  readonly on: string;
  readonly kind: RainKind;
  readonly source: "short" | "mid";
}

export const minutesOf = (time: string): number => {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
};

export const joinKinds = (kinds: ReadonlyArray<RainKind>): RainKind | undefined => {
  const rain = kinds.some((kind) => kind === "rain" || kind === "both");
  const snow = kinds.some((kind) => kind === "snow" || kind === "both");
  return rain && snow ? "both" : rain ? "rain" : snow ? "snow" : undefined;
};

export const shortKind = (hour: ShortHour): RainKind | undefined => {
  if (hour.pty === 3) return "snow";
  if (hour.pty === 2) return "both";
  if (hour.pty === 1 || hour.pty === 4) return "rain";
  return (hour.pop ?? 0) >= POP_NOTICE ? "rain" : undefined;
};

/** The kind a mid-term wording says: `눈` alone is snow, `비/눈` or both words is either, `비` and `소나기` are rain. */
export const midKind = (part: MidPart): RainKind | undefined => {
  const text = part.text ?? "";
  const rain = text.includes("비") || text.includes("소나기");
  const snow = text.includes("눈");
  if (rain && snow) return "both";
  if (snow) return "snow";
  if (rain) return "rain";
  return (part.pop ?? 0) >= POP_NOTICE ? "rain" : undefined;
};

/** The minutes of a day a plan takes on `day`: its time on its first day, and the daytime on the others (and when it has none). */
const intervalOn = (plan: OutdoorPlan, day: string): readonly [number, number] => {
  if (plan.start === undefined || day !== plan.on) return [DAYTIME_FROM, DAYTIME_UNTIL];
  const from = minutesOf(plan.start);
  return [from, plan.end === undefined ? from + 60 : minutesOf(plan.end)];
};

const PART_MINUTES = { am: [0, 720], pm: [720, 1440], day: [0, 1440] } as const;

/** Whether a plan is taken to be in a half of the day: a plan with no time is in both, as the mid-term forecast is read. */
const overlapsPart = (plan: OutdoorPlan, day: string, part: MidPart["part"]): boolean => {
  if (plan.start === undefined || day !== plan.on) return true;
  const [from, until] = intervalOn(plan, day);
  const [partFrom, partUntil] = PART_MINUTES[part];
  return from < partUntil && until > partFrom;
};

const noticeOnDay = (
  plan: OutdoorPlan,
  day: string,
  forecast: RainForecast,
  after: { readonly day: string; readonly minute: number } | undefined,
): RainNotice | undefined => {
  const hours = forecast.hours.filter((hour) => hour.on === day);
  const [from, until] = intervalOn(plan, day);
  // minutes counted from the midnight of the day `after` is in, which is the day of the person and may be yesterday
  if (after !== undefined && spanDays(after.day, day) * 1440 + until <= after.minute)
    return undefined;
  if (hours.length > 0) {
    const kind = joinKinds(
      hours.flatMap((hour) => {
        const found = shortKind(hour);
        const start = hour.hour * 60;
        return found !== undefined && from < start + hour.span * 60 && until > start ? [found] : [];
      }),
    );
    return kind === undefined ? undefined : { on: day, kind, source: "short" };
  }
  const mid = forecast.mid.find((each) => each.on === day);
  if (mid === undefined) return undefined;
  const kind = joinKinds(
    mid.parts.flatMap((part) => {
      const found = midKind(part);
      return found !== undefined && overlapsPart(plan, day, part.part) ? [found] : [];
    }),
  );
  return kind === undefined ? undefined : { on: day, kind, source: "mid" };
};

/**
 * The rain or snow expected for an outdoor plan, or none. The short-term forecast is read for the days it reaches: an hour
 * of the plan's time with a 60 percent chance or more, or with rain or snow forecast, is a notice (a day given by the
 * third hour is read where it overlaps the plan). Where the short-term forecast does not reach, the mid-term is read for
 * the half of the day the plan is in (the whole day from the eighth day on): 60 percent or more, or `비`, `눈` or `소나기` in
 * its wording. A plan with no time is read from six in the morning to ten at night, and in the mid-term in both halves.
 * The app and the server both ask this, so they say the same. `after` leaves out what has already passed: the day the
 * person is in and the minute of it, counted from that day's calendar midnight (past 1440 in the hours after midnight
 * before the day begins). A plan at a time before the hour its person's day begins is the next morning's: it is judged
 * on the next calendar day, and the notice still names the day the plan is on.
 */
export const rainNoticeOf = (
  plan: OutdoorPlan,
  forecast: RainForecast,
  after?: { readonly day: string; readonly minute: number },
): RainNotice | undefined => {
  const dawn =
    plan.start !== undefined && plan.dayStart !== undefined && isDawn(plan.start, plan.dayStart);
  const judged = dawn ? { ...plan, on: addDaysTo(plan.on, 1) } : plan;
  const last = judged.through ?? judged.on;
  const days = Math.min(spanDays(judged.on, last), 10);
  for (let ahead = 0; ahead <= days; ahead += 1) {
    const found = noticeOnDay(judged, addDaysTo(judged.on, ahead), forecast, after);
    if (found !== undefined) return dawn ? { ...found, on: plan.on } : found;
  }
  return undefined;
};
