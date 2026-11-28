import { formatShort, PROFILE_ZONE, todayOf } from "~/shared/lib/dates.ts";

const TIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: PROFILE_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** A moment as `11/26 14:30` in the profile's zone. */
export const whenOf = (moment: Date): string =>
  `${formatShort(todayOf(moment))} ${TIME.format(moment)}`;
