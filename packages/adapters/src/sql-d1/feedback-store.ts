import { D1Client } from "@effect/sql-d1/D1Client";
import { FeedbackLimitReached, type FeedbackRow, FeedbackStore } from "@nabom/application";
import { FeedbackContext, FeedbackId, FeedbackKind } from "@nabom/domain";
import { and, count, eq, lt, or } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { commit } from "./commit.ts";
import { storeFailed } from "./errors.ts";
import { orderBy, whereOf } from "./query-sql.ts";
import { feedback } from "./schema/app.ts";

const COLUMNS = { id: feedback.id, createdAt: feedback.createdAt };

const Received = Schema.Struct({ id: FeedbackId });
const ContextJson = Schema.fromJsonString(FeedbackContext);
const decodeContext = Schema.decodeEffect(ContextJson);
const encodeContext = Schema.encodeEffect(ContextJson);
const decodeKind = Schema.decodeUnknownEffect(FeedbackKind);

const rowOfStored = Effect.fn("FeedbackStoreD1.rowOf")(function* (
  stored: typeof feedback.$inferSelect,
) {
  const kind = yield* decodeKind(stored.kind);
  const context = yield* decodeContext(stored.context);
  const row: FeedbackRow = {
    owner: stored.owner,
    id: stored.id,
    kind,
    text: stored.text,
    context,
    createdAt: stored.createdAt,
    day: stored.day,
    state: stored.state === "filed" || stored.state === "failed" ? stored.state : "received",
    issueNumber: stored.issueNumber ?? undefined,
    issueState:
      stored.issueState === "open" || stored.issueState === "closed"
        ? stored.issueState
        : undefined,
    checkedAt: stored.checkedAt ?? undefined,
    reason: stored.reason ?? undefined,
    updatedAt: stored.updatedAt,
  };
  return row;
});

/** The SQL facade of the reports: one table; a report is written once under the command's key, then only its state changes. */
export const FeedbackStoreD1 = (db: D1Database): Layer.Layer<FeedbackStore> =>
  Layer.effect(
    FeedbackStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      const failed = (what: string) => (error: unknown) => storeFailed(what, error);
      const read = Effect.fn("FeedbackStoreD1.read")(
        function* (owner: string, id: string) {
          const rows = yield* drizzle
            .select()
            .from(feedback)
            .where(and(eq(feedback.owner, owner), eq(feedback.id, id)));
          const stored = rows[0];
          return stored === undefined ? undefined : yield* rowOfStored(stored);
        },
        Effect.mapError(failed("read a report")),
      );

      return FeedbackStore.of({
        receive: Effect.fn("FeedbackStoreD1.receive")(function* (request, row, limit) {
          const context = yield* encodeContext(row.context).pipe(
            Effect.mapError(failed("write a report")),
          );
          yield* commit({
            owner: request.owner,
            port: "app/App",
            method: request.method,
            key: request.key,
            input: request.input,
            result: Received,
            plan: () =>
              Effect.gen(function* () {
                const existing = yield* drizzle
                  .select({ id: feedback.id })
                  .from(feedback)
                  .where(and(eq(feedback.owner, row.owner), eq(feedback.id, row.id)))
                  .pipe(Effect.mapError(failed("look for the report")));
                // the same id is the same report, whatever the key
                if (existing.length > 0)
                  return { events: [], statements: [], result: { id: row.id } };
                const today = yield* drizzle
                  .select({ n: count() })
                  .from(feedback)
                  .where(and(eq(feedback.owner, row.owner), eq(feedback.day, row.day)))
                  .pipe(Effect.mapError(failed("count the day's reports")));
                if ((today[0]?.n ?? 0) >= limit) return yield* new FeedbackLimitReached();
                const insert = drizzle
                  .insert(feedback)
                  .values({
                    owner: row.owner,
                    id: row.id,
                    kind: row.kind,
                    text: row.text,
                    context,
                    createdAt: row.createdAt,
                    day: row.day,
                    state: row.state,
                    updatedAt: row.updatedAt,
                  })
                  .toSQL();
                return { events: [], statements: [insert], result: { id: row.id } };
              }),
          }).pipe(Effect.provideService(D1Client, client));
          const stored = yield* read(row.owner, row.id);
          return stored === undefined
            ? yield* storeFailed("read the report that was written", "it is not there")
            : stored;
        }),
        get: Effect.fn("FeedbackStoreD1.get")(function* (owner, id) {
          return yield* read(owner, id);
        }),
        list: Effect.fn("FeedbackStoreD1.list")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(feedback)
            .where(and(eq(feedback.owner, owner), whereOf(COLUMNS, query)))
            .orderBy(...orderBy(COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError(failed("list reports")));
          return yield* Effect.forEach(rows, (stored) =>
            rowOfStored(stored).pipe(Effect.mapError(failed("read a report"))),
          );
        }),
        save: Effect.fn("FeedbackStoreD1.save")(function* (row) {
          yield* drizzle
            .update(feedback)
            .set({
              state: row.state,
              issueNumber: row.issueNumber ?? null,
              issueState: row.issueState ?? null,
              checkedAt: row.checkedAt ?? null,
              reason: row.reason ?? null,
              updatedAt: row.updatedAt,
            })
            .where(and(eq(feedback.owner, row.owner), eq(feedback.id, row.id)))
            .pipe(Effect.mapError(failed("save a report")));
        }),
        stalled: Effect.fn("FeedbackStoreD1.stalled")(
          function* (receivedBefore, failedBefore, limit) {
            const rows = yield* drizzle
              .select()
              .from(feedback)
              .where(
                or(
                  and(eq(feedback.state, "received"), lt(feedback.updatedAt, receivedBefore)),
                  and(eq(feedback.state, "failed"), lt(feedback.updatedAt, failedBefore)),
                ),
              )
              .orderBy(feedback.updatedAt, feedback.id)
              .limit(limit)
              .pipe(Effect.mapError(failed("list the reports without a runner")));
            return yield* Effect.forEach(rows, (stored) =>
              rowOfStored(stored).pipe(Effect.mapError(failed("read a report"))),
            );
          },
        ),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
