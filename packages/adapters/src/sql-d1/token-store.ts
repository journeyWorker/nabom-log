import { TokenStore, type TokenRow } from "@nabom/application";
import { TokenConflict, TokenNotFound } from "@nabom/contract";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import { drizzle as drizzleOf } from "drizzle-orm/d1";
import { Effect, Layer } from "effect";
import { causeMessage, storeFailed } from "./errors.ts";
import { accessTokens } from "./schema/account.ts";

const rowOf = (row: typeof accessTokens.$inferSelect): TokenRow => ({
  id: row.id,
  owner: row.owner,
  name: row.name,
  mode: row.mode,
  prefix: row.prefix,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  ...(row.lastUsedOn === null ? {} : { lastUsedOn: row.lastUsedOn }),
});

const isUnique = (error: unknown): boolean => causeMessage(error).includes("UNIQUE");

/** The SQL facade of the access tokens: a plain table, the hash of a value and its owner; nothing of it is in the journal. */
export const TokenStoreD1 = (db: D1Database): Layer.Layer<TokenStore> => {
  const orm = drizzleOf(db);
  return Layer.succeed(
    TokenStore,
    TokenStore.of({
      find: Effect.fn("TokenStoreD1.find")(function* (hash) {
        const rows = yield* Effect.tryPromise({
          try: () => orm.select().from(accessTokens).where(eq(accessTokens.hash, hash)).limit(1),
          catch: (error) => storeFailed("read the token", error),
        });
        const row = rows[0];
        return row === undefined ? undefined : rowOf(row);
      }),
      touch: Effect.fn("TokenStoreD1.touch")(function* (id, day) {
        yield* Effect.tryPromise({
          try: () =>
            orm
              .update(accessTokens)
              .set({ lastUsedOn: day })
              .where(
                and(
                  eq(accessTokens.id, id),
                  or(isNull(accessTokens.lastUsedOn), ne(accessTokens.lastUsedOn, day)),
                ),
              ),
          catch: (error) => storeFailed("note the day a token was used", error),
        });
      }),
      list: Effect.fn("TokenStoreD1.list")(function* (owner) {
        const rows = yield* Effect.tryPromise({
          try: () =>
            orm
              .select()
              .from(accessTokens)
              .where(eq(accessTokens.owner, owner))
              .orderBy(accessTokens.createdAt, accessTokens.id),
          catch: (error) => storeFailed("list the tokens", error),
        });
        return rows.map(rowOf);
      }),
      create: Effect.fn("TokenStoreD1.create")(function* (row, hash, limit, now) {
        const result = yield* Effect.tryPromise({
          // the count and the insert are one statement: two requests cannot both pass the limit
          try: () =>
            db
              .prepare(
                `INSERT INTO access_tokens (id, owner, name, mode, prefix, hash, created_at, expires_at)
                 SELECT ?, ?, ?, ?, ?, ?, ?, ?
                 WHERE (SELECT count(*) FROM access_tokens WHERE owner = ? AND expires_at > ?) < ?`,
              )
              .bind(
                row.id,
                row.owner,
                row.name,
                row.mode,
                row.prefix,
                hash,
                row.createdAt,
                row.expiresAt,
                row.owner,
                now,
                limit,
              )
              .run(),
          catch: (error) =>
            isUnique(error)
              ? new TokenConflict({ message: "this id is another token's" })
              : storeFailed("keep the token", error),
        });
        if (result.meta.changes === 0)
          return yield* new TokenConflict({
            message: `you already have ${limit} tokens: revoke one you no longer use first`,
          });
      }),
      revoke: Effect.fn("TokenStoreD1.revoke")(function* (owner, id) {
        const found = yield* Effect.tryPromise({
          try: () =>
            orm
              .delete(accessTokens)
              .where(and(eq(accessTokens.id, id), eq(accessTokens.owner, owner)))
              .returning({ id: accessTokens.id }),
          catch: (error) => storeFailed("revoke the token", error),
        });
        if (found.length === 0) return yield* new TokenNotFound({ message: `no token ${id}` });
      }),
    }),
  );
};
