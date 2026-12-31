import { nowDate } from "../../runtime/index.ts";
import { PROFILE_ZONE } from "../dates.ts";
import { dayStartMinutes } from "./start.ts";

/**
 * Minutes since the midnight that begins the person's day (D65): the clock's minutes in the profile's zone, and a day
 * later (1440 and more) for the hours before the hour the day begins at, which are the end of yesterday's day (01:30 of a
 * day that begins at six is 1530). It is where the line of now stands on the axis of today.
 */
export const minutesNow = (now: Date = nowDate(), zone: string = PROFILE_ZONE): number => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const minutes = read("hour") * 60 + read("minute");
  return minutes < dayStartMinutes() ? minutes + 1440 : minutes;
};
