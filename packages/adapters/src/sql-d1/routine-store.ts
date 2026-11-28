import { D1Client } from "@effect/sql-d1/D1Client";
import {
  RoutineRefused,
  type RoutineReader,
  RoutineStore,
  RoutineWritten,
} from "@nabom/application";
import {
  evolveRoutines,
  type RestRow,
  type RoutineState,
  type RoutineWorld,
  restKey,
  routineEventScopes,
  type StickerState,
} from "@nabom/domain";
import { and, eq, gte, lte } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { commit, type NewEvent, type SqlStatement } from "./commit.ts";
import { storeFailed } from "./errors.ts";
import { orderBy, whereOf } from "./query-sql.ts";
import {
  restOfRow,
  routineOfRow,
  rowOfRest,
  rowOfRoutine,
  rowOfSticker,
  stickerOfRow,
} from "./routine-rows.ts";
import { restPeriods, routines, stickers } from "./schema/routine.ts";
import { uuidV7 } from "./uuid.ts";

const ROUTINE_COLUMNS = { id: routines.id, order: routines.position };
const STICKER_COLUMNS = {
  id: stickers.id,
  on: stickers.on,
  routineId: stickers.routineId,
  kind: stickers.kind,
};
const REST_COLUMNS = {
  id: restPeriods.restId,
  routineId: restPeriods.routineId,
  from: restPeriods.startsOn,
};

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const PORT = "routine/Routine";

type Drizzle = SQLiteD1Drizzle.EffectSQLiteD1Database;

const keyed = <V>(states: ReadonlyArray<V>, key: (state: V) => string) =>
  states.map((state) => [key(state), state] as const);

/** The rows of one command: what it loaded, by key. The store folds the decision's events over them. */
const loaderOf = (drizzle: Drizzle, owner: string) => {
  let routineRows: ReadonlyMap<string, RoutineState> = new Map();
  let restRows: ReadonlyMap<string, RestRow> = new Map();
  let stickerRows: ReadonlyMap<string, StickerState> = new Map();
  const failed = (what: string) => (error: unknown) => storeFailed(`read ${what}`, error);
  const addRoutines = (states: ReadonlyArray<RoutineState>) => {
    routineRows = new Map([...routineRows, ...keyed(states, (each) => each.id)]);
  };
  const addRests = (states: ReadonlyArray<RestRow>) => {
    restRows = new Map([
      ...restRows,
      ...keyed(states, (each) => restKey(each.restId, each.routineId)),
    ]);
  };
  const addStickers = (states: ReadonlyArray<StickerState>) => {
    stickerRows = new Map([...stickerRows, ...keyed(states, (each) => each.id)]);
  };
  const reader: RoutineReader = {
    routines: drizzle
      .select()
      .from(routines)
      .where(eq(routines.owner, owner))
      .pipe(
        Effect.flatMap((rows) => Effect.forEach(rows, (row) => routineOfRow(row))),
        Effect.mapError(failed("the routines")),
        Effect.map(addRoutines),
      ),
    routine: (id) =>
      drizzle
        .select()
        .from(routines)
        .where(and(eq(routines.owner, owner), eq(routines.id, id)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => routineOfRow(row))),
          Effect.mapError(failed("the routine")),
          Effect.map(addRoutines),
        ),
    routineRests: (routineId) =>
      drizzle
        .select()
        .from(restPeriods)
        .where(and(eq(restPeriods.owner, owner), eq(restPeriods.routineId, routineId)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => restOfRow(row))),
          Effect.mapError(failed("the days off")),
          Effect.map(addRests),
        ),
    rest: (restId) =>
      drizzle
        .select()
        .from(restPeriods)
        .where(and(eq(restPeriods.owner, owner), eq(restPeriods.restId, restId)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => restOfRow(row))),
          Effect.mapError(failed("the rest period")),
          Effect.map(addRests),
        ),
    sticker: (id) =>
      drizzle
        .select()
        .from(stickers)
        .where(and(eq(stickers.owner, owner), eq(stickers.id, id)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => stickerOfRow(row))),
          Effect.mapError(failed("the sticker")),
          Effect.map(addStickers),
        ),
    stickers: (routineId, from, to) =>
      drizzle
        .select()
        .from(stickers)
        .where(
          and(
            eq(stickers.owner, owner),
            eq(stickers.routineId, routineId),
            gte(stickers.on, from),
            to === undefined ? undefined : lte(stickers.on, to),
          ),
        )
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => stickerOfRow(row))),
          Effect.mapError(failed("the stickers")),
          Effect.map(addStickers),
        ),
    snapshot: (): RoutineWorld => ({
      routines: routineRows,
      rests: restRows,
      stickers: stickerRows,
    }),
  };
  return reader;
};

const differs = (a: object, b: object): boolean =>
  Object.entries(a).some(([key, value]) => Reflect.get(b, key) !== value);

/** The statements that bring the stored rows from `before` to `after`: an upsert for a row that is new or changed, a delete for one that is gone. */
export const changesOf = (
  drizzle: Drizzle,
  owner: string,
  before: RoutineWorld,
  after: RoutineWorld,
) => {
  const statements: Array<SqlStatement> = [];
  for (const [id, state] of after.routines) {
    const row = rowOfRoutine(owner, state);
    const old = before.routines.get(id);
    if (old !== undefined && !differs(row, rowOfRoutine(owner, old))) continue;
    const { owner: _o, id: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(routines)
        .values(row)
        .onConflictDoUpdate({ target: [routines.owner, routines.id], set })
        .toSQL(),
    );
  }
  for (const [key, state] of after.rests) {
    const row = rowOfRest(owner, state);
    const old = before.rests.get(key);
    if (old !== undefined && !differs(row, rowOfRest(owner, old))) continue;
    const { owner: _o, restId: _r, routineId: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(restPeriods)
        .values(row)
        .onConflictDoUpdate({
          target: [restPeriods.owner, restPeriods.restId, restPeriods.routineId],
          set,
        })
        .toSQL(),
    );
  }
  for (const [key, state] of before.rests)
    if (!after.rests.has(key))
      statements.push(
        drizzle
          .delete(restPeriods)
          .where(
            and(
              eq(restPeriods.owner, owner),
              eq(restPeriods.restId, state.restId),
              eq(restPeriods.routineId, state.routineId),
            ),
          )
          .toSQL(),
      );
  for (const [id, state] of after.stickers) {
    const row = rowOfSticker(owner, state);
    const old = before.stickers.get(id);
    if (old !== undefined && !differs(row, rowOfSticker(owner, old))) continue;
    const { owner: _o, id: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(stickers)
        .values(row)
        .onConflictDoUpdate({ target: [stickers.owner, stickers.id], set })
        .toSQL(),
    );
  }
  for (const id of before.stickers.keys())
    if (!after.stickers.has(id))
      statements.push(
        drizzle
          .delete(stickers)
          .where(and(eq(stickers.owner, owner), eq(stickers.id, id)))
          .toSQL(),
      );
  return statements;
};

/**
 * The SQL facade of the routines and the journal's write path for them: a write loads the rows the rule decides on,
 * folds the decision's events over them and commits the events, the idempotency record and the rows that changed in one
 * batch.
 */
export const RoutineStoreD1 = (db: D1Database): Layer.Layer<RoutineStore> =>
  Layer.effect(
    RoutineStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      return RoutineStore.of({
        listRoutines: Effect.fn("RoutineStoreD1.listRoutines")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(routines)
            .where(and(eq(routines.owner, owner), whereOf(ROUTINE_COLUMNS, query)))
            .orderBy(...orderBy(ROUTINE_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list routines", error)));
          return yield* Effect.forEach(rows, (row) =>
            routineOfRow(row).pipe(
              Effect.mapError((error) => storeFailed("read a routine", error)),
            ),
          );
        }),
        listStickers: Effect.fn("RoutineStoreD1.listStickers")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(stickers)
            .where(and(eq(stickers.owner, owner), whereOf(STICKER_COLUMNS, query)))
            .orderBy(...orderBy(STICKER_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list stickers", error)));
          return yield* Effect.forEach(rows, (row) =>
            stickerOfRow(row).pipe(
              Effect.mapError((error) => storeFailed("read a sticker", error)),
            ),
          );
        }),
        listRests: Effect.fn("RoutineStoreD1.listRests")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(restPeriods)
            .where(and(eq(restPeriods.owner, owner), whereOf(REST_COLUMNS, query)))
            .orderBy(...orderBy(REST_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list days off", error)));
          return yield* Effect.forEach(rows, (row) =>
            restOfRow(row).pipe(Effect.mapError((error) => storeFailed("read days off", error))),
          );
        }),
        write: Effect.fn("RoutineStoreD1.write")(function* (request, run) {
          const { owner } = request;
          return yield* commit({
            owner,
            port: PORT,
            method: request.method,
            key: request.key,
            input: request.input,
            result: RoutineWritten,
            plan: (head) =>
              Effect.gen(function* () {
                const reader = loaderOf(drizzle, owner);
                const decision = yield* run(reader);
                if (decision.refused)
                  return yield* new RoutineRefused({ reason: decision.refusal });
                const before = reader.snapshot();
                let after = before;
                const events: Array<NewEvent> = [];
                const scopes = new Set<string>();
                for (const event of decision.events) {
                  after = evolveRoutines(after, event);
                  for (const scope of routineEventScopes(event)) scopes.add(scope);
                  const made = yield* uuidV7;
                  events.push({
                    id: `evt_${made}`,
                    type: event.type,
                    subject: event.subject,
                    occurredAt: event.occurredAt,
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
                    routines: [...after.routines.values()],
                    rests: [...after.rests.values()],
                    stickers: [...after.stickers.values()],
                  },
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
