import { useEffect, useState } from "react";
import { msUntilNextDay, type LocalDate, todayOf } from "../dates.ts";
import { useDayStart } from "./start.ts";

/**
 * Today as the person's day has it (the profile's zone, and the hour the day begins at: D65), drawn again when that day
 * ends (at the hour the next one begins, and when the app is brought back after a night in the background, and when the
 * hour is changed). The server counts a day of reports in the person's day, so what is held off until "tomorrow" (a report
 * the day's limit turned away) is let go when the server's day changes, wherever the device is: not at the device's own
 * midnight, which in another zone is a different moment.
 */
export const useToday = (): LocalDate => {
  const start = useDayStart();
  const [today, setToday] = useState(() => todayOf());
  useEffect(() => {
    const refresh = (): void => setToday(todayOf());
    refresh();
    const timer = setTimeout(refresh, msUntilNextDay(new Date()) + 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today, start]);
  return today;
};
