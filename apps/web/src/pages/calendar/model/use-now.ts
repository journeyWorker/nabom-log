import { useEffect, useState } from "react";
import { minutesNow } from "~/shared/lib/day/index.ts";

/** The time now, as minutes since the midnight that begins the person's day, drawn again every half minute while `active` (the line of now is only on today). */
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
