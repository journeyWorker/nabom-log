import { useEffect, useState } from "react";
import { msUntilNextDay, type LocalDate, todayOf } from "./dates.ts";

/**
 * Today in the profile's zone, drawn again when that day ends (at the next midnight of the profile's zone, and when the app
 * is brought back after a night in the background). The server counts a day of reports in the profile's zone, so what is
 * held off until "tomorrow" (a report the day's limit turned away) is let go when the server's day changes, wherever the
 * device is: not at the device's own midnight, which in another zone is a different moment.
 */
export const useToday = (): LocalDate => {
  const [today, setToday] = useState(() => todayOf());
  useEffect(() => {
    const refresh = (): void => setToday(todayOf());
    const timer = setTimeout(refresh, msUntilNextDay(new Date()) + 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);
  return today;
};
