import { D1Client } from "@effect/sql-d1/D1Client";
import { type NoticeState, NoticeStore } from "@nabom/application";
import { eq } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Duration, Effect, Layer } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { rainNotices } from "./schema/weather.ts";

/** D1 binds at most 100 values to a statement: a notice binds four. */
const ROWS_PER_STATEMENT = 20;
/** A notice is about a day within ten days: a row older than this can never be asked about again, and is dropped as others are written. */
const KEPT = Duration.days(60);

/** The SQL facade of the rain notices that were sent or left where they are: a row for each, by the plan, its day and its time. */
export const NoticeStoreD1 = (db: D1Database): Layer.Layer<NoticeStore> =>
  Layer.effect(
    NoticeStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      const failed = (what: string) => (error: unknown) => storeFailed(what, error);
      return NoticeStore.of({
        states: Effect.fn("NoticeStoreD1.states")(function* (owner) {
          const rows = yield* drizzle
            .select()
            .from(rainNotices)
            .where(eq(rainNotices.owner, owner))
            .pipe(Effect.mapError(failed("read the notices")));
          const states = new Map<string, NoticeState>();
          for (const row of rows)
            if (row.state === "sent" || row.state === "dismissed") states.set(row.key, row.state);
          return states;
        }),
        mark: Effect.fn("NoticeStoreD1.mark")(function* (owner, keys, state, now) {
          const inserts = Array.from(
            { length: Math.ceil(keys.length / ROWS_PER_STATEMENT) },
            (_none, chunk) => {
              const built = drizzle
                .insert(rainNotices)
                .values(
                  keys
                    .slice(chunk * ROWS_PER_STATEMENT, (chunk + 1) * ROWS_PER_STATEMENT)
                    .map((key) => ({ owner, key, state, updatedAt: now })),
                )
                .onConflictDoUpdate({
                  target: [rainNotices.owner, rainNotices.key],
                  set: { state, updatedAt: now },
                })
                .toSQL();
              return client.unsafe(built.sql, built.params);
            },
          );
          const old = client.unsafe("DELETE FROM rain_notices WHERE updated_at < ?", [
            now - Duration.toMillis(KEPT),
          ]);
          yield* client.batch([...inserts, old]).pipe(Effect.mapError(failed("keep the notices")));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
