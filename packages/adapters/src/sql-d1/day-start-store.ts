import { DayStarts } from "@nabom/application";
import { DEFAULT_DAY_START } from "@nabom/domain";
import { eq } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { dayStarts } from "./schema/weather.ts";

/** The SQL facade of the hour each person's day begins at: one row for a person who chose, none for the rest. */
export const DayStartStoreD1 = (db: D1Database): Layer.Layer<DayStarts> =>
  Layer.effect(
    DayStarts,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      return DayStarts.of({
        of: Effect.fn("DayStartStoreD1.of")(function* (owner) {
          const rows = yield* drizzle
            .select({ hour: dayStarts.hour })
            .from(dayStarts)
            .where(eq(dayStarts.owner, owner))
            .pipe(Effect.mapError((error) => storeFailed("read the hour a day begins at", error)));
          return rows[0]?.hour ?? DEFAULT_DAY_START;
        }),
        set: Effect.fn("DayStartStoreD1.set")(function* (owner, hour) {
          yield* drizzle
            .insert(dayStarts)
            .values({ owner, hour })
            .onConflictDoUpdate({ target: dayStarts.owner, set: { hour } })
            .pipe(Effect.mapError((error) => storeFailed("keep the hour a day begins at", error)));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
