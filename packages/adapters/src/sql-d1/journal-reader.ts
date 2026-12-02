import { JournalReader } from "@nabom/application";
import { and, asc, eq, gt, lte, max } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { journal } from "./schema/journal.ts";

/** A person's journal read in order by position: the head first, then the rows up to it, so a row is never skipped. */
export const JournalReaderD1 = (db: D1Database): Layer.Layer<JournalReader> =>
  Layer.effect(
    JournalReader,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const headOf = Effect.fn("JournalReaderD1.head")(function* (owner: string) {
        const heads = yield* drizzle
          .select({ head: max(journal.seq) })
          .from(journal)
          .where(eq(journal.owner, owner))
          .pipe(Effect.mapError((error) => storeFailed("read the journal head", error)));
        return heads[0]?.head ?? 0;
      });
      return JournalReader.of({
        head: headOf,
        since: Effect.fn("JournalReaderD1.since")(function* (owner, after) {
          const head = yield* headOf(owner);
          const rows = yield* drizzle
            .select({
              module: journal.module,
              type: journal.type,
              subjectKind: journal.subjectKind,
              subjectId: journal.subjectId,
              occurredAt: journal.occurredAt,
              cause: journal.cause,
              payload: journal.payload,
            })
            .from(journal)
            .where(and(eq(journal.owner, owner), gt(journal.seq, after), lte(journal.seq, head)))
            .orderBy(asc(journal.seq))
            .pipe(Effect.mapError((error) => storeFailed("read the journal", error)));
          return {
            head,
            rows: rows.map((row) => ({
              module: row.module,
              fact: {
                type: row.type,
                subjectKind: row.subjectKind,
                subjectId: row.subjectId,
                occurredAt: row.occurredAt ?? undefined,
                cause: row.cause ?? undefined,
                payload: row.payload,
              },
            })),
          };
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
