import { useEffect, useState } from "react";
import { PROFILE_ZONE } from "~/shared/lib/dates.ts";

/** Minutes since midnight in the profile's zone. */
export const minutesNow = (now: Date = new Date(), zone: string = PROFILE_ZONE): number => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return read("hour") * 60 + read("minute");
};

/** The time now, as minutes since midnight, drawn again every half minute while `active` (the line of now is only on today). */
export function useMinutesNow(active: boolean): number {
  const [now, setNow] = useState(() => minutesNow());
  useEffect(() => {
    if (!active) return undefined;
    setNow(minutesNow());
    const timer = window.setInterval(() => setNow(minutesNow()), 30_000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}
