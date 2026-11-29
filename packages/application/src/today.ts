import { dayOf, spanDays, todayIn } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { Clock, Effect } from "effect";
import type { DayStartsShape } from "./ports/day-starts.ts";

/**
 * The most a device's "today" may differ from the day the person is in at the server's clock: a device that tells the
 * truth is within a day of it (the offline outbox sends what it wrote a little later, ADR 0005 decision 3). Anything else
 * is a wrong clock on the device, or a start of the day it does not know.
 */
const TODAY_WINDOW_DAYS = 1;

/**
 * The device's "today" is checked against the person's own day (D65: it changes at the hour they chose). The day the person
 * is in is at most a day from the UTC day (the start moves it back by up to 23 hours from Korean time, which is nine ahead),
 * so a `today` that is the UTC day is within the window whatever the hour is, and the hour is read only for the others.
 */
export const checkToday = Effect.fn("Today.check")(function* (
  days: DayStartsShape,
  owner: string,
  today: string,
) {
  const now = yield* Clock.currentTimeMillis;
  if (today === todayIn("UTC", now)) return;
  const day = dayOf(now, yield* days.of(owner));
  if (Math.abs(spanDays(day, today)) > TODAY_WINDOW_DAYS)
    return yield* new InputInvalid({
      message: "today is more than a day from the day you are in: check the clock of the device",
      field: "/today",
      hint: "set the date and time of the device to automatic and send again",
    });
});
