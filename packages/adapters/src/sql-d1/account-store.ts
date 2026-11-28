import { D1Client } from "@effect/sql-d1/D1Client";
import { AccountStore } from "@nabom/application";
import { Invite, InviteConflict, InviteNotFound } from "@nabom/contract";
import { Clock, Effect, Layer, Schema } from "effect";
import { eq, or } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { SqlD1 } from "./client.ts";
import { commit } from "./commit.ts";
import { storeFailed } from "./errors.ts";
import { orderBy, whereOf } from "./query-sql.ts";
import { invites } from "./schema/account.ts";

const COLUMNS = { id: invites.id, email: invites.email };
const decodeInvite = Schema.decodeUnknownEffect(Invite);
const Removed = Schema.Struct({ id: Schema.String });
const PORT = "account/Account";

/** The SQL facade of the invites. An invite is a plain row (ADR 0004 decision 9); its commands go through the same write path as every command, so a retry is one write. */
export const AccountStoreD1 = (db: D1Database): Layer.Layer<AccountStore> =>
  Layer.effect(
    AccountStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      return AccountStore.of({
        isInvited: Effect.fn("AccountStoreD1.isInvited")(function* (email) {
          const rows = yield* drizzle
            .select({ id: invites.id })
            .from(invites)
            .where(eq(invites.email, email))
            .limit(1)
            .pipe(Effect.mapError((error) => storeFailed("read the invite", error)));
          return rows.length > 0;
        }),
        list: Effect.fn("AccountStoreD1.list")(function* (query, count) {
          const rows = yield* drizzle
            .select({ id: invites.id, email: invites.email })
            .from(invites)
            .where(whereOf(COLUMNS, query))
            .orderBy(...orderBy(COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list invites", error)));
          return yield* Effect.forEach(rows, (row) =>
            decodeInvite(row).pipe(
              Effect.mapError((error) => storeFailed("read an invite", error)),
            ),
          );
        }),
        create: Effect.fn("AccountStoreD1.create")(function* (request, invite) {
          return yield* commit({
            ...request,
            port: PORT,
            result: Invite,
            plan: () =>
              Effect.gen(function* () {
                const found = yield* drizzle
                  .select({ id: invites.id })
                  .from(invites)
                  .where(or(eq(invites.id, invite.id), eq(invites.email, invite.email)))
                  .limit(1)
                  .pipe(Effect.mapError((error) => storeFailed("read the invite", error)));
                if (found.length > 0)
                  return yield* new InviteConflict({
                    message: "this email is already invited, or this id is another invite's",
                  });
                const now = yield* Clock.currentTimeMillis;
                return {
                  events: [],
                  statements: [
                    drizzle
                      .insert(invites)
                      .values({
                        id: invite.id,
                        email: invite.email,
                        invitedBy: request.owner,
                        createdAt: now,
                      })
                      .toSQL(),
                  ],
                  result: invite,
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
        }),
        remove: Effect.fn("AccountStoreD1.remove")(function* (request, id) {
          return yield* commit({
            ...request,
            port: PORT,
            result: Removed,
            plan: () =>
              Effect.gen(function* () {
                const found = yield* drizzle
                  .select({ id: invites.id })
                  .from(invites)
                  .where(eq(invites.id, id))
                  .limit(1)
                  .pipe(Effect.mapError((error) => storeFailed("read the invite", error)));
                if (found.length === 0)
                  return yield* new InviteNotFound({ message: `no invite ${id}` });
                return {
                  events: [],
                  statements: [drizzle.delete(invites).where(eq(invites.id, id)).toSQL()],
                  result: { id },
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
