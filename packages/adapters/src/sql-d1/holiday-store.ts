import { D1Client } from "@effect/sql-d1/D1Client";
import { HolidayStore } from "@nabom/application";
import { Holiday } from "@nabom/contract";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { orderBy, whereOf } from "./query-sql.ts";
import { holidays } from "./schema/holiday.ts";

const COLUMNS = { id: holidays.id, on: holidays.on, name: holidays.name };

const decodeHoliday = Schema.decodeUnknownEffect(Holiday);

/** D1 binds at most 100 values to a statement: a row binds three. */
const ROWS_PER_STATEMENT = 30;

/** The SQL facade of the `holidays` table: read with the registry's conditions, replaced whole in one batch. */
export const HolidayStoreD1 = (db: D1Database): Layer.Layer<HolidayStore> =>
  Layer.effect(
    HolidayStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      return HolidayStore.of({
        list: Effect.fn("HolidayStoreD1.list")(function* (query, count) {
          const rows = yield* drizzle
            .select()
            .from(holidays)
            .where(whereOf(COLUMNS, query))
            .orderBy(...orderBy(COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list holidays", error)));
          return yield* Effect.forEach(rows, (row) =>
            decodeHoliday(row).pipe(
              Effect.mapError((error) => storeFailed("read a holiday", error)),
            ),
          );
        }),
        replace: Effect.fn("HolidayStoreD1.replace")(function* (days) {
          const inserts = Array.from(
            { length: Math.ceil(days.length / ROWS_PER_STATEMENT) },
            (_none, chunk) => {
              const part = days.slice(chunk * ROWS_PER_STATEMENT, (chunk + 1) * ROWS_PER_STATEMENT);
              const built = drizzle
                .insert(holidays)
                .values(
                  part.map((day) => ({ id: `${day.on}/${day.name}`, on: day.on, name: day.name })),
                )
                .toSQL();
              return client.unsafe(built.sql, built.params);
            },
          );
          const cleared = drizzle.delete(holidays).toSQL();
          yield* client
            .batch([client.unsafe(cleared.sql, cleared.params), ...inserts])
            .pipe(Effect.mapError((error) => storeFailed("replace the holidays", error)));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
