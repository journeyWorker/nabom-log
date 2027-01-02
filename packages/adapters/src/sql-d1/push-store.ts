import { PushStore } from "@nabom/application";
import { and, eq, type SQL, sql } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { pushSubscriptions } from "./schema/weather.ts";

/**
 * The statement that takes away the devices of a login of a person that ends, with the ones that say no login. It is not
 * run here: the sign-in's adapter puts it in one batch with the end of the login (ADR 0009 decision 3). It answers the
 * `login` of each row it took.
 */
export const pushRemovalOf =
  (db: D1Database) =>
  (owner: string, login: string): D1PreparedStatement =>
    db
      .prepare(
        "DELETE FROM push_subscriptions WHERE owner = ? AND (login IS NULL OR login = ?) RETURNING login",
      )
      .bind(owner, login);

/**
 * The SQL facade of the devices that take notifications: one row for each browser, by its endpoint, which is unique in the
 * table. `loginHeld` is the condition, made by the sign-in's adapter, that a login is still the person's.
 */
export const PushStoreD1 = (
  db: D1Database,
  loginHeld: (owner: string, login: string) => SQL,
): Layer.Layer<PushStore> =>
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
            ...(row.login === null ? {} : { login: row.login }),
          }));
        }),
        upsert: Effect.fn("PushStoreD1.upsert")(function* (owner, row, login, now) {
          const { endpoint, p256dh, auth } = row;
          // one statement: a logout cannot come between the look at the login and the write. The values are in the order
          // of the table's columns
          const kept = yield* (
            drizzle
              .insert(pushSubscriptions)
              .select(
                sql`select ${owner}, ${row.id}, ${endpoint}, ${p256dh}, ${auth}, ${now}, ${login} where ${loginHeld(owner, login)}`,
              )
              // the same browser again: its keys are the new ones, and it is this person's and this login's from now on
              .onConflictDoUpdate({
                target: pushSubscriptions.endpoint,
                set: { owner, p256dh, auth, login },
              })
              .onConflictDoUpdate({
                target: [pushSubscriptions.owner, pushSubscriptions.id],
                set: { endpoint, p256dh, auth, login },
              })
              .returning({ id: pushSubscriptions.id })
              .pipe(Effect.mapError(failed("keep a device")))
          );
          const written = kept[0];
          return written === undefined ? undefined : { ...row, id: written.id };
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
