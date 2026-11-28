import { useEffect, useState } from "react";
import { PROFILE_ZONE } from "~/shared/lib/dates.ts";

const hourNow = (): number =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: PROFILE_ZONE,
    }).format(new Date()),
  );

/** The hour it is in Korea, read again every minute: the weather of today is said from it. */
export const useKoreanHour = (): number => {
  const [hour, setHour] = useState(hourNow);
  useEffect(() => {
    const timer = setInterval(() => setHour(hourNow()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return hour;
};
