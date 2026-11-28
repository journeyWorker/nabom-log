import { spanDays, todayIn } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { Clock, Effect } from "effect";

/**
 * The most a device's "today" may differ from the server's UTC day: the zones of the world span UTC-12 to UTC+14, so a
 * device that tells the truth is within a day of it. Anything else is a wrong clock on the device (ADR 0005 decision 3).
 */
const TODAY_WINDOW_DAYS = 1;

export const checkToday = Effect.fn("Today.check")(function* (today: string) {
  const now = yield* Clock.currentTimeMillis;
  if (Math.abs(spanDays(todayIn("UTC", now), today)) > TODAY_WINDOW_DAYS)
    return yield* new InputInvalid({
      message: "today is more than a day from the server's day: check the clock of the device",
      field: "/today",
      hint: "set the date and time of the device to automatic and send again",
    });
});
