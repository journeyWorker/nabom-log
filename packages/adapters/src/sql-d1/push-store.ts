import { PushStore } from "@nabom/application";
import { and, eq } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { pushSubscriptions } from "./schema/weather.ts";

/** The SQL facade of the devices that take notifications: one row for each browser, by its endpoint, which is unique in the table. */
export const PushStoreD1 = (db: D1Database): Layer.Layer<PushStore> =>
  Layer.effect(
    PushStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const failed = (what: string) => (error: unknown) => storeFailed(what, error);
      return PushStore.of({
        list: Effect.fn("PushStoreD1.list")(function* (owner) {
          const rows = yield* drizzle
            .select()
            .from(pushSubscriptions)
            .where(eq(pushSubscriptions.owner, owner))
            .orderBy(pushSubscriptions.createdAt, pushSubscriptions.id)
            .pipe(Effect.mapError(failed("list the devices")));
          return rows.map((row) => ({
            id: row.id,
            endpoint: row.endpoint,
            p256dh: row.p256dh,
            auth: row.auth,
          }));
        }),
        upsert: Effect.fn("PushStoreD1.upsert")(function* (owner, row, now) {
          const same = yield* drizzle
            .select({ id: pushSubscriptions.id })
            .from(pushSubscriptions)
            .where(eq(pushSubscriptions.endpoint, row.endpoint))
            .pipe(Effect.mapError(failed("read a device")));
          const known = same[0];
          if (known !== undefined) {
            // the same browser again: its keys are the new ones, and it is this person's from now on
            yield* drizzle
              .update(pushSubscriptions)
              .set({ owner, p256dh: row.p256dh, auth: row.auth })
              .where(eq(pushSubscriptions.endpoint, row.endpoint))
              .pipe(Effect.mapError(failed("keep a device")));
            return { ...row, id: known.id };
          }
          yield* drizzle
            .insert(pushSubscriptions)
            .values({ owner, ...row, createdAt: now })
            .onConflictDoUpdate({
              target: [pushSubscriptions.owner, pushSubscriptions.id],
              set: { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
            })
            .pipe(Effect.mapError(failed("keep a device")));
          return row;
        }),
        remove: Effect.fn("PushStoreD1.remove")(function* (owner, id) {
          yield* drizzle
            .delete(pushSubscriptions)
            .where(and(eq(pushSubscriptions.owner, owner), eq(pushSubscriptions.id, id)))
            .pipe(Effect.mapError(failed("remove a device")));
        }),
        drop: Effect.fn("PushStoreD1.drop")(function* (owner, id) {
          yield* drizzle
            .delete(pushSubscriptions)
            .where(and(eq(pushSubscriptions.owner, owner), eq(pushSubscriptions.id, id)))
            .pipe(Effect.mapError(failed("forget a device")));
        }),
        owners: Effect.gen(function* () {
          const rows = yield* drizzle
            .selectDistinct({ owner: pushSubscriptions.owner })
            .from(pushSubscriptions)
            .pipe(Effect.mapError(failed("list who has a device")));
          return rows.map((row) => row.owner);
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
