import { TZDate } from "@date-fns/tz";
import { addDaysTo, todayIn } from "../calendar.ts";
import { DEFAULT_ZONE } from "../bundle.ts";

/** The hours (Korean time) the short-term forecast is issued at; the ultraviolet index is issued every third hour from midnight. */
export const SHORT_ISSUE_HOURS = [2, 5, 8, 11, 14, 17, 20, 23] as const;
export const UV_ISSUE_HOURS = [0, 3, 6, 9, 12, 15, 18, 21] as const;

/** Minutes after the issue a forecast can be had: the service says ten for the short-term and the ultraviolet index. */
const AFTER_ISSUE = 10;
/** The mid-term forecast is issued once a day, at 18:00 (a call for the 06:00 issue answered `no data` all day when tried on 2026-11-29). */
const MID_ISSUE_HOUR = 18;
/**
 * The ultra-short-term observation is made on the hour and can be had forty minutes after it; the ultra-short-term forecast
 * is issued at half past each hour and can be had forty-five minutes after that (the weather service's own words). Both come
 * every hour.
 */
const NCST_AFTER = 40;
const ULTRA_AFTER = 30 + 45;

const compact = (day: string): string => day.replaceAll("-", "");

const minuteOfDay = (epochMs: number): number => {
  const at = new TZDate(epochMs, DEFAULT_ZONE);
  return at.getHours() * 60 + at.getMinutes();
};

/** The last issue at or before now, ten minutes allowed for the service to have it: its day, its hour. */
const lastIssue = (
  epochMs: number,
  hours: ReadonlyArray<number>,
): { readonly day: string; readonly hour: number } => {
  const today = todayIn(DEFAULT_ZONE, epochMs);
  const minute = minuteOfDay(epochMs);
  const latestToday = hours.filter((hour) => hour * 60 + AFTER_ISSUE <= minute).at(-1);
  if (latestToday !== undefined) return { day: today, hour: latestToday };
  return { day: addDaysTo(today, -1), hour: hours.at(-1) ?? 0 };
};

const hh = (hour: number): string => String(hour).padStart(2, "0");

/** The short-term forecast to ask for now: `base_date`, `base_time`, and `base` as the forecast keeps it (`2026-11-28T17`). */
export const latestShortBase = (
  epochMs: number,
): { readonly date: string; readonly time: string; readonly base: string } => {
  const { day, hour } = lastIssue(epochMs, SHORT_ISSUE_HOURS);
  return { date: compact(day), time: `${hh(hour)}00`, base: `${day}T${hh(hour)}` };
};

/** The ultraviolet index to ask for now: `time` as `YYYYMMDDHH`, and `base` as the forecast keeps it. */
export const latestUvBase = (epochMs: number): { readonly time: string; readonly base: string } => {
  const { day, hour } = lastIssue(epochMs, UV_ISSUE_HOURS);
  return { time: `${compact(day)}${hh(hour)}`, base: `${day}T${hh(hour)}` };
};

/** The mid-term forecast to ask for now: `tmFc`, the 18:00 issue of today or, before it, of yesterday (the service gives the last 24 hours). */
export const latestMidTmFc = (epochMs: number): string => {
  const { day } = lastIssue(epochMs, [MID_ISSUE_HOUR]);
  return `${compact(day)}${hh(MID_ISSUE_HOUR)}00`;
};

/** The hour (in Korean time) of the last hourly issue that can be had at `epochMs`, when each takes `delay` minutes after its hour to be had. */
const hourlyIssue = (
  epochMs: number,
  delay: number,
): { readonly day: string; readonly hour: number } => {
  const shifted = epochMs - delay * 60_000;
  return { day: todayIn(DEFAULT_ZONE, shifted), hour: Math.floor(minuteOfDay(shifted) / 60) };
};

/** The observation to ask for now: `base_date`, `base_time` (the hour) and `base` as it is kept (`2026-11-28T14`). */
export const latestNcstBase = (
  epochMs: number,
): { readonly date: string; readonly time: string; readonly base: string } => {
  const { day, hour } = hourlyIssue(epochMs, NCST_AFTER);
  return { date: compact(day), time: `${hh(hour)}00`, base: `${day}T${hh(hour)}` };
};

/** The ultra-short-term forecast to ask for now: the issue at half past the hour; `base` is kept as the hour (`2026-11-28T14`), as the service words it. */
export const latestUltraBase = (
  epochMs: number,
): { readonly date: string; readonly time: string; readonly base: string } => {
  const { day, hour } = hourlyIssue(epochMs, ULTRA_AFTER);
  return { date: compact(day), time: `${hh(hour)}30`, base: `${day}T${hh(hour)}` };
};

/** The day of an epoch in Korean time, and the minute of it: what a forecast is read against. */
export const koreanNow = (epochMs: number): { readonly day: string; readonly minute: number } => ({
  day: todayIn(DEFAULT_ZONE, epochMs),
  minute: minuteOfDay(epochMs),
});

/**
 * Whether the Cron run at `scheduledMs` is the day's one for the work that is done once a day (the clean-up, the weekly
 * copy, the holidays, the zone list): the one run at 02:10 UTC of the Cron that runs every ten minutes (a run a few minutes late
 * still counts, the one before and the one after it do not). The other runs take only what is stale.
 */
export const isDailyRun = (scheduledMs: number): boolean => {
  const at = new TZDate(scheduledMs, "UTC");
  return at.getHours() === 2 && at.getMinutes() >= 10 && at.getMinutes() < 20;
};

/** When a notice may be sent: from 08:00 to 21:00 Korean time. What is found at night waits for the 08:15 run. */
export const MAY_SEND_FROM = 8 * 60;
export const MAY_SEND_UNTIL = 21 * 60;
export const maySendAt = (epochMs: number): boolean => {
  const minute = minuteOfDay(epochMs);
  return minute >= MAY_SEND_FROM && minute <= MAY_SEND_UNTIL;
};
