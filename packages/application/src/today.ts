import { dayOf, spanDays, todayIn } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { Clock, Duration, Effect } from "effect";
import type { DayStartsShape } from "./ports/day-starts.ts";

/**
 * How far ahead of the day the person is in (at the server's clock) a device's "today" may be: a device that tells the
 * truth is not ahead at all, and the little there is to forgive is the clock of the device and the hour the person's day
 * begins at, so a day. Anything ahead of that is a wrong clock.
 *
 * Behind is never refused: the offline outbox sends what it wrote on the days it was away, and the day it wrote on is the
 * day each rule judges it by (a plan is done on that day, a postponement cannot go before it, a sticker is for a day that
 * had come by it). A write is found out for a day too late only by the rules, with the state it meets.
 */
const MAX_AHEAD = Duration.days(1);

/**
 * The device's "today" is checked against the person's own day (D65: it changes at the hour they chose). The day the person
 * is in is at most a day from the UTC day, so a `today` that is the UTC day or before it is within the limit whatever the
 * hour is, and the hour is read only for the others.
 *
 * Called from the plan of a command, which the store runs only for a command it has no record of (`sql-d1/commit.ts`): a
 * command that was taken already is answered with what it was answered, whatever day it is now.
 */
export const checkToday = Effect.fn("Today.check")(function* (
  days: DayStartsShape,
  owner: string,
  today: string,
) {
  const now = yield* Clock.currentTimeMillis;
  if (today <= todayIn("UTC", now)) return;
  const day = dayOf(now, yield* days.of(owner));
  if (spanDays(day, today) > Duration.toDays(MAX_AHEAD))
    return yield* new InputInvalid({
      message:
        "today is more than a day ahead of the day you are in: check the clock of the device",
      field: "/today",
      hint: "set the date and time of the device to automatic and send again",
    });
});
