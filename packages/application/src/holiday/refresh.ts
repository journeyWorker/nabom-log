import { holidaysOfCalendar } from "@nabom/domain";
import { Effect } from "effect";
import { HolidaySource } from "../ports/holiday-source.ts";
import { HolidayStore } from "../ports/holiday-store.ts";

/** What a refresh did: the table has `days` days now, or it was kept as it was because of `reason`. */
export type Refreshed =
  | { readonly kind: "replaced"; readonly days: number }
  | { readonly kind: "kept"; readonly reason: string };

/**
 * The Cron's daily work of the `holiday` plugin: takes the public calendar and puts its red days in the place of the
 * table. It never fails and never leaves a worse table: when the calendar cannot be had, or has no holiday at all (its
 * address or its form changed), the table is kept and the next day asks again. The reason is logged, which is how
 * someone notices that the calendar changed.
 */
export const refreshHolidays = Effect.fn("Holiday.refresh")(function* () {
  const source = yield* HolidaySource;
  const store = yield* HolidayStore;
  const kept = (reason: string) =>
    Effect.logError(`holidays kept as they were: ${reason}`).pipe(
      Effect.as<Refreshed>({ kind: "kept", reason }),
    );
  return yield* Effect.gen(function* () {
    const days = holidaysOfCalendar(yield* source.calendar);
    if (days.length === 0) return yield* kept("the calendar has no public holiday in it");
    yield* store.replace(days);
    const done: Refreshed = { kind: "replaced", days: days.length };
    return done;
  }).pipe(
    Effect.catchTags({
      HolidaySourceFailed: (failure) => kept(failure.message),
      StoreFailed: (failure) => kept(failure.message),
    }),
  );
});
