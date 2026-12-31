import { Duration } from "effect";
import { useEffect, useState } from "react";
import { PROFILE_ZONE } from "~/shared/lib/dates.ts";
import { dayStartHour } from "~/shared/lib/day/index.ts";
import { everyInterval, nowDate } from "~/shared/runtime/index.ts";

const POLL_EVERY = Duration.minutes(1);

/** The hour it is in Korea; before the hour the day begins at it is a day later (25 is one in the morning of the day that began yesterday). */
const hourNow = (): number => {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: PROFILE_ZONE,
    }).format(nowDate()),
  );
  return hour < dayStartHour() ? hour + 24 : hour;
};

/** The hour it is in the person's day (24 and more for the morning that still belongs to yesterday), read again every minute: the weather of today is said from it. */
export const useKoreanHour = (): number => {
  const [hour, setHour] = useState(hourNow);
  useEffect(() => everyInterval(POLL_EVERY, () => setHour(hourNow())), []);
  return hour;
};
