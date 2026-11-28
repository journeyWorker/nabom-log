import { TrialStore } from "@nabom/application";
import { TrialItem } from "@nabom/contract";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { trialItems } from "./schema/trial.ts";
import { orderBy, whereOf } from "./query-sql.ts";

const COLUMNS = {
  id: trialItems.id,
  name: trialItems.name,
  on: trialItems.on,
  status: trialItems.status,
};

const decodeItem = Schema.decodeUnknownEffect(TrialItem);

/**
 * The trial plugin's SQL facade over the one `trial_items` table, read through drizzle's Effect D1 driver on the
 * binding's `D1Client`.
 */
export const TrialStoreD1 = (db: D1Database): Layer.Layer<TrialStore> =>
  Layer.effect(
    TrialStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      return TrialStore.of({
        list: Effect.fn("TrialStoreD1.list")(function* (query, count) {
          const rows = yield* drizzle
            .select()
            .from(trialItems)
            .where(whereOf(COLUMNS, query))
            .orderBy(...orderBy(COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list trial items", error)));
          return yield* Effect.forEach(rows, (row) =>
            decodeItem(row).pipe(
              Effect.mapError((error) => storeFailed("read a trial item", error)),
            ),
          );
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
