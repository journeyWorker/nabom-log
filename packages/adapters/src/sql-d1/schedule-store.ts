import { D1Client } from "@effect/sql-d1/D1Client";
import { ScheduleRefused, type ScheduleReader, ScheduleStore, Written } from "@nabom/application";
import {
  eventScopes,
  type OverrideState,
  overrideKey,
  type PlanItemState,
  type SeriesState,
  type World,
} from "@nabom/domain";
import { evolve } from "@nabom/domain";
import { and, eq, gte, lt, lte, sql } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { commit, type NewEvent, type SqlStatement } from "./commit.ts";
import { storeFailed } from "./errors.ts";
import { orderBy, whereOf } from "./query-sql.ts";
import {
  isBare,
  itemOfRow,
  orderOfRow,
  overrideOfRow,
  rowOfItem,
  rowOfOrder,
  rowOfOverride,
  rowOfSeries,
  seriesOfRow,
} from "./schedule-rows.ts";
import { listOrders, occurrenceOverrides, planItems, planSeries } from "./schema/schedule.ts";
import { uuidV7 } from "./uuid.ts";

/** The order and the cursor of the items: a plan on the someday list has no day, which is `''` there, so a page can end on it. */
const ITEM_KEYS = {
  id: planItems.id,
  on: sql`coalesce(${planItems.on}, '')`,
};

const ITEM_COLUMNS = {
  id: planItems.id,
  on: planItems.on,
  // the last day of a plan: its day, or the last of the days it spans
  endOn: sql`coalesce(${planItems.endOn}, ${planItems.on})`,
  placement: planItems.placement,
  moved: planItems.moved,
  outcome: planItems.outcome,
  doneOn: planItems.doneOn,
  category: planItems.category,
  parent: planItems.parentRoot,
};
const SERIES_COLUMNS = { id: planSeries.id, start: planSeries.start };
const ORDER_COLUMNS = { id: listOrders.list, list: listOrders.list, on: listOrders.on };

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const PORT = "schedule/Schedule";

type Drizzle = SQLiteD1Drizzle.EffectSQLiteD1Database;

/** The rows of one command: what it loaded, by key. The store folds the decision's events over them. */
const loaderOf = (drizzle: Drizzle, owner: string) => {
  let items: ReadonlyMap<string, PlanItemState> = new Map();
  let series: ReadonlyMap<string, SeriesState> = new Map();
  let overrides: ReadonlyMap<string, OverrideState> = new Map();
  let orders: ReadonlyMap<string, ReadonlyArray<string>> = new Map();
  const failed = (what: string) => (error: unknown) => storeFailed(`read ${what}`, error);
  const reader: ScheduleReader = {
    item: Effect.fn("ScheduleStoreD1.loadItem")((id: string) =>
      drizzle
        .select()
        .from(planItems)
        .where(and(eq(planItems.owner, owner), eq(planItems.id, id)))
        .limit(1)
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => itemOfRow(row))),
          Effect.mapError(failed("the plan item")),
          Effect.map((states) => {
            items = new Map([...items, ...states.map((state) => [state.id, state] as const)]);
          }),
        ),
    ),
    chain: Effect.fn("ScheduleStoreD1.loadChain")((root: string) =>
      drizzle
        .select()
        .from(planItems)
        .where(and(eq(planItems.owner, owner), eq(planItems.chainRoot, root)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => itemOfRow(row))),
          Effect.mapError(failed("the chain")),
          Effect.map((states) => {
            items = new Map([...items, ...states.map((state) => [state.id, state] as const)]);
          }),
        ),
    ),
    children: Effect.fn("ScheduleStoreD1.loadChildren")((key: string) =>
      drizzle
        .select()
        .from(planItems)
        .where(and(eq(planItems.owner, owner), eq(planItems.parentRoot, key)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => itemOfRow(row))),
          Effect.mapError(failed("the to-dos of a plan")),
          Effect.map((states) => {
            items = new Map([...items, ...states.map((state) => [state.id, state] as const)]);
          }),
        ),
    ),
    seriesChildren: Effect.fn("ScheduleStoreD1.loadSeriesChildren")((seriesId: string) =>
      drizzle
        .select()
        .from(planItems)
        .where(
          and(
            eq(planItems.owner, owner),
            // every key of the repeat's days: `<id>/` up to, not including, `<id>0` ('0' follows '/')
            gte(planItems.parentRoot, `${seriesId}/`),
            lt(planItems.parentRoot, `${seriesId}0`),
          ),
        )
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => itemOfRow(row))),
          Effect.mapError(failed("the to-dos of a repeat")),
          Effect.map((states) => {
            items = new Map([...items, ...states.map((state) => [state.id, state] as const)]);
          }),
        ),
    ),
    series: Effect.fn("ScheduleStoreD1.loadSeries")((id: string) =>
      Effect.gen(function* () {
        const rows = yield* drizzle
          .select()
          .from(planSeries)
          .where(and(eq(planSeries.owner, owner), eq(planSeries.id, id)))
          .limit(1);
        const found = yield* Effect.forEach(rows, (row) => seriesOfRow(row));
        series = new Map([...series, ...found.map((state) => [state.id, state] as const)]);
        if (found.length === 0) return;
        const stored = yield* drizzle
          .select()
          .from(occurrenceOverrides)
          .where(and(eq(occurrenceOverrides.owner, owner), eq(occurrenceOverrides.seriesId, id)));
        const states = yield* Effect.forEach(stored, (each) => overrideOfRow(each));
        overrides = new Map([
          ...overrides,
          ...states.map((each) => [overrideKey(each.seriesId, each.originalDate), each] as const),
        ]);
      }).pipe(Effect.mapError(failed("the repeat"))),
    ),
    order: Effect.fn("ScheduleStoreD1.loadOrder")((list: string) =>
      drizzle
        .select()
        .from(listOrders)
        .where(and(eq(listOrders.owner, owner), eq(listOrders.list, list)))
        .limit(1)
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => orderOfRow(row))),
          Effect.mapError(failed("the order of a list")),
          Effect.map((found) => {
            orders = new Map([...orders, ...found.map((each) => [each.list, each.order] as const)]);
          }),
        ),
    ),
    snapshot: (): World => ({ items, series, overrides, orders }),
  };
  return reader;
};

/** The statements that bring the stored rows from `before` to `after`: an upsert for a row that is new or changed, a delete for one that is gone. */
export const changesOf = (drizzle: Drizzle, owner: string, before: World, after: World) => {
  const statements: Array<SqlStatement> = [];
  for (const [id, state] of after.items) {
    const row = rowOfItem(owner, state);
    const old = before.items.get(id);
    if (old !== undefined && JSON.stringify(rowOfItem(owner, old)) === JSON.stringify(row))
      continue;
    const { owner: _o, id: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(planItems)
        .values(row)
        .onConflictDoUpdate({ target: [planItems.owner, planItems.id], set })
        .toSQL(),
    );
  }
  for (const id of before.items.keys())
    if (!after.items.has(id))
      statements.push(
        drizzle
          .delete(planItems)
          .where(and(eq(planItems.owner, owner), eq(planItems.id, id)))
          .toSQL(),
      );
  for (const [id, state] of after.series) {
    const row = rowOfSeries(owner, state);
    const old = before.series.get(id);
    if (old !== undefined && JSON.stringify(rowOfSeries(owner, old)) === JSON.stringify(row))
      continue;
    const { owner: _o, id: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(planSeries)
        .values(row)
        .onConflictDoUpdate({ target: [planSeries.owner, planSeries.id], set })
        .toSQL(),
    );
  }
  for (const [key, state] of after.overrides) {
    const old = before.overrides.get(key);
    if (isBare(state)) {
      if (old !== undefined && !isBare(old))
        statements.push(
          drizzle
            .delete(occurrenceOverrides)
            .where(
              and(
                eq(occurrenceOverrides.owner, owner),
                eq(occurrenceOverrides.seriesId, state.seriesId),
                eq(occurrenceOverrides.originalDate, state.originalDate),
              ),
            )
            .toSQL(),
        );
      continue;
    }
    const row = rowOfOverride(owner, state);
    if (old !== undefined && JSON.stringify(rowOfOverride(owner, old)) === JSON.stringify(row))
      continue;
    const { owner: _o, seriesId: _s, originalDate: _d, ...set } = row;
    statements.push(
      drizzle
        .insert(occurrenceOverrides)
        .values(row)
        .onConflictDoUpdate({
          target: [
            occurrenceOverrides.owner,
            occurrenceOverrides.seriesId,
            occurrenceOverrides.originalDate,
          ],
          set,
        })
        .toSQL(),
    );
  }
  for (const [list, order] of after.orders) {
    const old = before.orders.get(list);
    if (old !== undefined && old.length === order.length && old.every((n, at) => n === order[at]))
      continue;
    const row = rowOfOrder(owner, list, order);
    statements.push(
      drizzle
        .insert(listOrders)
        .values(row)
        .onConflictDoUpdate({
          target: [listOrders.owner, listOrders.list],
          set: { on: row.on, names: row.names },
        })
        .toSQL(),
    );
  }
  return statements;
};

/**
 * The SQL facade of the schedule and the journal's write path for it. A write loads the rows the rule decides on at the
 * journal's head, folds the decision's events over them, and commits the events, the idempotency record and the rows
 * that changed in one batch.
 */
export const ScheduleStoreD1 = (db: D1Database): Layer.Layer<ScheduleStore> =>
  Layer.effect(
    ScheduleStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      return ScheduleStore.of({
        list: Effect.fn("ScheduleStoreD1.list")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(planItems)
            .where(and(eq(planItems.owner, owner), whereOf(ITEM_COLUMNS, query, ITEM_KEYS)))
            .orderBy(...orderBy(ITEM_KEYS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list plan items", error)));
          return yield* Effect.forEach(rows, (row) =>
            itemOfRow(row).pipe(Effect.mapError((error) => storeFailed("read a plan item", error))),
          );
        }),
        listSeries: Effect.fn("ScheduleStoreD1.listSeries")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(planSeries)
            .where(and(eq(planSeries.owner, owner), whereOf(SERIES_COLUMNS, query)))
            .orderBy(...orderBy(SERIES_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list repeats", error)));
          return yield* Effect.forEach(rows, (row) =>
            seriesOfRow(row).pipe(Effect.mapError((error) => storeFailed("read a repeat", error))),
          );
        }),
        listOrders: Effect.fn("ScheduleStoreD1.listOrders")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(listOrders)
            .where(and(eq(listOrders.owner, owner), whereOf(ORDER_COLUMNS, query)))
            .orderBy(...orderBy(ORDER_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list the orders of lists", error)));
          return yield* Effect.forEach(rows, (row) =>
            orderOfRow(row).pipe(
              Effect.mapError((error) => storeFailed("read the order of a list", error)),
            ),
          );
        }),
        repeatsBetween: Effect.fn("ScheduleStoreD1.repeatsBetween")(function* (owner, from, to) {
          const series = yield* drizzle
            .select()
            .from(planSeries)
            .where(and(eq(planSeries.owner, owner), lte(planSeries.start, to)))
            .pipe(Effect.mapError((error) => storeFailed("read the repeats", error)));
          const overrides = yield* drizzle
            .select()
            .from(occurrenceOverrides)
            .where(
              and(
                eq(occurrenceOverrides.owner, owner),
                gte(occurrenceOverrides.originalDate, from),
                lte(occurrenceOverrides.originalDate, to),
              ),
            )
            .pipe(Effect.mapError((error) => storeFailed("read the occurrences", error)));
          return {
            series: yield* Effect.forEach(series, (row) =>
              seriesOfRow(row).pipe(
                Effect.mapError((error) => storeFailed("read a repeat", error)),
              ),
            ),
            overrides: yield* Effect.forEach(overrides, (row) =>
              overrideOfRow(row).pipe(
                Effect.mapError((error) => storeFailed("read an occurrence", error)),
              ),
            ),
          };
        }),
        write: Effect.fn("ScheduleStoreD1.write")(function* (request, run) {
          const { owner } = request;
          return yield* commit({
            owner,
            port: PORT,
            method: request.method,
            key: request.key,
            input: request.input,
            result: Written,
            plan: (head) =>
              Effect.gen(function* () {
                const reader = loaderOf(drizzle, owner);
                const decision = yield* run(reader);
                if (decision.refused)
                  return yield* new ScheduleRefused({ reason: decision.refusal });
                const before = reader.snapshot();
                let after = before;
                const events: Array<NewEvent> = [];
                const scopes = new Set<string>();
                for (const event of decision.events) {
                  after = evolve(after, event);
                  for (const scope of eventScopes(event)) scopes.add(scope);
                  const made = yield* uuidV7;
                  events.push({
                    id: `evt_${made}`,
                    type: event.type,
                    subject: event.subject,
                    ...(event.occurredAt === undefined ? {} : { occurredAt: event.occurredAt }),
                    // a token's number is written beside what it changed; a browser's call is the person's own
                    actor: request.via ?? owner,
                    schemaVersion: 1,
                    ...(event.cause === undefined ? {} : { cause: event.cause }),
                    // failure-policy: an event's data is JSON by its own Schema: failing to encode it is a bug of the rule
                    payload: yield* encodeJson(event.data).pipe(Effect.orDie),
                  });
                }
                return {
                  events,
                  statements: changesOf(drizzle, owner, before, after),
                  result: {
                    head: head + events.length,
                    scopes: [...scopes].sort(),
                    items: [...after.items.values()],
                    series: [...after.series.values()],
                    overrides: [...after.overrides.values()],
                  },
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
