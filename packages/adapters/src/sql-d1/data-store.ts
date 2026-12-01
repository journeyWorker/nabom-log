import { D1Client } from "@effect/sql-d1/D1Client";
import { DataStore, type JobRow } from "@nabom/application";
import {
  type BundlePhoto,
  BundleImportedData,
  DEFAULT_EMOTION_MAP,
  decodeEvent,
  decodeRecordEvent,
  decodeRoutineEvent,
  type EmotionState,
  evolve,
  evolveRecord,
  evolveRoutines,
  type ExportSnapshot,
  type JournalEntry,
  type OverrideState,
  overrideKey,
  type PlanItemState,
  type RecordWorld,
  type RoutineWorld,
  restKey,
  type World,
} from "@nabom/domain";
import { and, asc, eq, gt, inArray, lte, max, notInArray, sql } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Result, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { commit, type NewEvent, type SqlStatement } from "./commit.ts";
import { storeFailed } from "./errors.ts";
import { dayOfRow, emotionOfRow, photoOfRow } from "./record-rows.ts";
import { changesOf as recordChanges } from "./record-store.ts";
import { restOfRow, routineOfRow, stickerOfRow } from "./routine-rows.ts";
import { changesOf as routineChanges } from "./routine-store.ts";
import { itemOfRow, orderOfRow, overrideOfRow, seriesOfRow } from "./schedule-rows.ts";
import { changesOf as scheduleChanges } from "./schedule-store.ts";
import { jobs } from "./schema/data.ts";
import { idempotency, journal } from "./schema/journal.ts";
import { dayEntries, moods, photos, uploads } from "./schema/record.ts";
import { restPeriods, routines, stickers } from "./schema/routine.ts";
import { listOrders, occurrenceOverrides, planItems, planSeries } from "./schema/schedule.ts";
import { uuidV7 } from "./uuid.ts";

type Drizzle = SQLiteD1Drizzle.EffectSQLiteD1Database;

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const WrittenResult = Schema.Struct({ head: Schema.Int, written: Schema.Int });

const jobOf = (row: typeof jobs.$inferSelect): JobRow => ({
  owner: row.owner,
  id: row.id,
  kind: row.kind === "export" || row.kind === "backup" ? row.kind : "import",
  state: row.state,
  reason: row.reason ?? undefined,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  detail: row.detail,
});

const rowOfJob = (job: JobRow): typeof jobs.$inferInsert => ({
  owner: job.owner,
  id: job.id,
  kind: job.kind,
  state: job.state,
  reason: job.reason ?? null,
  createdAt: job.createdAt,
  expiresAt: job.expiresAt,
  detail: job.detail,
});

/** The whole schedule of a person: what a restore folds events over. */
const scheduleWorld = (drizzle: Drizzle, owner: string) =>
  Effect.gen(function* () {
    const [itemRows, seriesRows, overrideRows, orderRows] = yield* Effect.all([
      drizzle.select().from(planItems).where(eq(planItems.owner, owner)),
      drizzle.select().from(planSeries).where(eq(planSeries.owner, owner)),
      drizzle.select().from(occurrenceOverrides).where(eq(occurrenceOverrides.owner, owner)),
      drizzle.select().from(listOrders).where(eq(listOrders.owner, owner)),
    ]);
    const items = yield* Effect.forEach(itemRows, (row) => itemOfRow(row));
    const series = yield* Effect.forEach(seriesRows, (row) => seriesOfRow(row));
    const overrides = yield* Effect.forEach(overrideRows, (row) => overrideOfRow(row));
    const orders = yield* Effect.forEach(orderRows, (row) => orderOfRow(row));
    return {
      items: new Map(items.map((each) => [each.id, each] as const)),
      series: new Map(series.map((each) => [each.id, each] as const)),
      overrides: new Map(
        overrides.map((each) => [overrideKey(each.seriesId, each.originalDate), each] as const),
      ),
      orders: new Map(orders.map((each) => [each.list, each.order] as const)),
    } satisfies World;
  });

const routineWorld = (drizzle: Drizzle, owner: string) =>
  Effect.gen(function* () {
    const [routineRows, restRows, stickerRows] = yield* Effect.all([
      drizzle.select().from(routines).where(eq(routines.owner, owner)),
      drizzle.select().from(restPeriods).where(eq(restPeriods.owner, owner)),
      drizzle.select().from(stickers).where(eq(stickers.owner, owner)),
    ]);
    const routineStates = yield* Effect.forEach(routineRows, (row) => routineOfRow(row));
    const rests = yield* Effect.forEach(restRows, (row) => restOfRow(row));
    const stickerStates = yield* Effect.forEach(stickerRows, (row) => stickerOfRow(row));
    return {
      routines: new Map(routineStates.map((each) => [each.id, each] as const)),
      rests: new Map(rests.map((each) => [restKey(each.restId, each.routineId), each] as const)),
      stickers: new Map(stickerStates.map((each) => [each.id, each] as const)),
    } satisfies RoutineWorld;
  });

const recordWorld = (drizzle: Drizzle, owner: string) =>
  Effect.gen(function* () {
    const [dayRows, moodRows, photoRows] = yield* Effect.all([
      drizzle.select().from(dayEntries).where(eq(dayEntries.owner, owner)),
      drizzle.select().from(moods).where(eq(moods.owner, owner)),
      drizzle.select().from(photos).where(eq(photos.owner, owner)),
    ]);
    const days = yield* Effect.forEach(dayRows, (row) => dayOfRow(row));
    const emotions = yield* Effect.forEach(moodRows, (row) => emotionOfRow(row));
    const placed = yield* Effect.forEach(photoRows, (row) => photoOfRow(row));
    return {
      emotions: new Map<string, EmotionState>([
        ...DEFAULT_EMOTION_MAP,
        ...emotions.map((each) => [each.id, each] as const),
      ]),
      days: new Map(days.map((each) => [each.day, each] as const)),
      photos: new Map(placed.map((each) => [each.id, each] as const)),
      uploads: new Set<string>(),
    } satisfies RecordWorld;
  });

const entryOf = (row: typeof journal.$inferSelect): JournalEntry => ({
  id: row.id,
  seq: row.seq,
  module: row.module,
  type: row.type,
  subjectKind: row.subjectKind,
  subjectId: row.subjectId,
  occurredAt: row.occurredAt ?? undefined,
  recordedAt: row.recordedAt,
  actor: row.actor,
  schemaVersion: row.schemaVersion,
  cause: row.cause ?? undefined,
  payload: row.payload,
});

/**
 * The SQL facade of the jobs, of the journal read as a whole, and of the one write path of a restore: a chunk of
 * records is folded over the rows of the plugins they change and committed with its own idempotency record in one batch.
 */
export const DataStoreD1 = (db: D1Database): Layer.Layer<DataStore> =>
  Layer.effect(
    DataStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      const failed = (what: string) => (error: unknown) => storeFailed(what, error);

      return DataStore.of({
        createJob: Effect.fn("DataStoreD1.createJob")(function* (job) {
          yield* drizzle
            .insert(jobs)
            .values(rowOfJob(job))
            .onConflictDoNothing()
            .pipe(Effect.mapError(failed("create a job")));
          const rows = yield* drizzle
            .select()
            .from(jobs)
            .where(and(eq(jobs.owner, job.owner), eq(jobs.id, job.id)))
            .pipe(Effect.mapError(failed("read a job")));
          const stored = rows[0];
          return stored === undefined ? job : jobOf(stored);
        }),
        getJob: Effect.fn("DataStoreD1.getJob")(function* (owner, id) {
          const rows = yield* drizzle
            .select()
            .from(jobs)
            .where(and(eq(jobs.owner, owner), eq(jobs.id, id)))
            .pipe(Effect.mapError(failed("read a job")));
          const row = rows[0];
          return row === undefined ? undefined : jobOf(row);
        }),
        saveJob: Effect.fn("DataStoreD1.saveJob")(function* (job) {
          const { owner: _o, id: _i, ...set } = rowOfJob(job);
          yield* drizzle
            .update(jobs)
            .set(set)
            .where(and(eq(jobs.owner, job.owner), eq(jobs.id, job.id)))
            .pipe(Effect.mapError(failed("save a job")));
        }),
        openJobs: Effect.fn("DataStoreD1.openJobs")(function* (states, limit) {
          const rows = yield* drizzle
            .select()
            .from(jobs)
            .where(inArray(jobs.state, [...states]))
            .orderBy(asc(jobs.createdAt))
            .limit(limit)
            .pipe(Effect.mapError(failed("read the open jobs")));
          return rows.map(jobOf);
        }),
        jobsOf: Effect.fn("DataStoreD1.jobsOf")(function* (owner, kind, states) {
          const rows = yield* drizzle
            .select()
            .from(jobs)
            .where(
              and(eq(jobs.owner, owner), eq(jobs.kind, kind), inArray(jobs.state, [...states])),
            )
            .pipe(Effect.mapError(failed("read the jobs of a person")));
          return rows.map(jobOf);
        }),
        expiredJobs: Effect.fn("DataStoreD1.expiredJobs")(function* (now, limit) {
          const rows = yield* drizzle
            .select()
            .from(jobs)
            .where(lte(jobs.expiresAt, now))
            .limit(limit)
            .pipe(Effect.mapError(failed("read the expired jobs")));
          return rows.map(jobOf);
        }),
        deleteJob: Effect.fn("DataStoreD1.deleteJob")(function* (owner, id) {
          yield* drizzle
            .delete(jobs)
            .where(and(eq(jobs.owner, owner), eq(jobs.id, id)))
            .pipe(Effect.mapError(failed("delete a job")));
        }),
        expireKeys: Effect.fn("DataStoreD1.expireKeys")(function* (before, limit) {
          const gone = yield* drizzle
            .delete(idempotency)
            .where(
              sql`rowid IN (SELECT rowid FROM idempotency WHERE committed_at < ${before} LIMIT ${limit})`,
            )
            .returning({ key: idempotency.key })
            .pipe(Effect.mapError(failed("delete the answers past their days")));
          return gone.length;
        }),
        journalHead: Effect.fn("DataStoreD1.journalHead")(function* (owner) {
          const rows = yield* drizzle
            .select({ head: max(journal.seq) })
            .from(journal)
            .where(eq(journal.owner, owner))
            .pipe(Effect.mapError(failed("read the journal head")));
          return rows[0]?.head ?? 0;
        }),
        journalPage: Effect.fn("DataStoreD1.journalPage")(function* (owner, after, head, limit) {
          const rows = yield* drizzle
            .select()
            .from(journal)
            .where(and(eq(journal.owner, owner), gt(journal.seq, after), lte(journal.seq, head)))
            .orderBy(asc(journal.seq))
            .limit(limit)
            .pipe(Effect.mapError(failed("read the journal")));
          return rows.map(entryOf);
        }),
        snapshotOf: Effect.fn("DataStoreD1.snapshotOf")(function* (owner) {
          const [schedule, routine, record, uploaded] = yield* Effect.all([
            scheduleWorld(drizzle, owner),
            routineWorld(drizzle, owner),
            recordWorld(drizzle, owner),
            drizzle
              .select({ id: uploads.id, sha: uploads.imageSha256 })
              .from(uploads)
              .where(eq(uploads.owner, owner)),
          ]).pipe(Effect.mapError(failed("read the rows of a person")));
          const sha = new Map(uploaded.map((each) => [each.id, each.sha] as const));
          const sortBy = <V>(list: Iterable<V>, key: (value: V) => string): Array<V> =>
            [...list].toSorted((a, b) => (key(a) < key(b) ? -1 : 1));
          const snapshot: ExportSnapshot = {
            schedule: {
              items: sortBy(schedule.items.values(), (each: PlanItemState) => each.id),
              series: sortBy(schedule.series.values(), (each) => each.id),
              overrides: sortBy(schedule.overrides.values(), (each: OverrideState) =>
                overrideKey(each.seriesId, each.originalDate),
              ),
              orders: sortBy(
                [...schedule.orders].map(([list, order]) => ({ list, order })),
                (each) => each.list,
              ),
            },
            routine: {
              routines: sortBy(routine.routines.values(), (each) => each.id),
              rests: sortBy(routine.rests.values(), (each) => restKey(each.restId, each.routineId)),
              stickers: sortBy(routine.stickers.values(), (each) => each.id),
            },
            record: {
              emotions: sortBy(record.emotions.values(), (each) => each.id),
              days: sortBy(record.days.values(), (each) => each.day),
              photos: sortBy(record.photos.values(), (each) => each.id),
            },
          };
          const list: Array<BundlePhoto> = snapshot.record.photos.map((each) => ({
            id: each.id,
            date: each.day,
            sha256: sha.get(each.id) ?? "",
            file: `photos/${each.id}.jpg`,
          }));
          return { snapshot, photos: list };
        }),
        ownersWithoutJob: Effect.fn("DataStoreD1.ownersWithoutJob")(function* (id, limit) {
          const rows = yield* drizzle
            .selectDistinct({ owner: journal.owner })
            .from(journal)
            .where(
              notInArray(
                journal.owner,
                drizzle.select({ owner: jobs.owner }).from(jobs).where(eq(jobs.id, id)),
              ),
            )
            .orderBy(asc(journal.owner))
            .limit(limit)
            .pipe(Effect.mapError(failed("read who has no copy yet")));
          return rows.map((row) => row.owner);
        }),
        jobNamed: Effect.fn("DataStoreD1.jobNamed")(function* (id) {
          const rows = yield* drizzle
            .select({ id: jobs.id })
            .from(jobs)
            .where(eq(jobs.id, id))
            .limit(1)
            .pipe(Effect.mapError(failed("read whether a job exists")));
          return rows.length > 0;
        }),
        heldEventIds: Effect.fn("DataStoreD1.heldEventIds")(function* (owner, ids) {
          if (ids.length === 0) return new Set<string>();
          const rows = yield* drizzle
            .select({ id: journal.id })
            .from(journal)
            .where(and(eq(journal.owner, owner), inArray(journal.id, [...ids])))
            .pipe(Effect.mapError(failed("read which events are held")));
          return new Set(rows.map((row) => row.id));
        }),
        heldSubjects: Effect.fn("DataStoreD1.heldSubjects")(function* (owner, keys) {
          const held = new Set<string>();
          const by = (prefix: string) =>
            keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
          const ask = <Row extends { readonly id: string }>(
            prefix: string,
            run: (ids: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<Row>, unknown>,
          ) =>
            Effect.gen(function* () {
              const ids = by(prefix);
              if (ids.length === 0) return;
              for (const row of yield* run(ids)) held.add(`${prefix}${row.id}`);
            });
          yield* Effect.all([
            ask("schedule:plan-item/", (ids) =>
              drizzle
                .select({ id: planItems.id })
                .from(planItems)
                .where(and(eq(planItems.owner, owner), inArray(planItems.id, [...ids]))),
            ),
            ask("schedule:plan-series/", (ids) =>
              drizzle
                .select({ id: planSeries.id })
                .from(planSeries)
                .where(and(eq(planSeries.owner, owner), inArray(planSeries.id, [...ids]))),
            ),
            ask("routine:routine/", (ids) =>
              drizzle
                .select({ id: routines.id })
                .from(routines)
                .where(and(eq(routines.owner, owner), inArray(routines.id, [...ids]))),
            ),
            ask("routine:rest-period/", (ids) =>
              drizzle
                .selectDistinct({ id: restPeriods.restId })
                .from(restPeriods)
                .where(and(eq(restPeriods.owner, owner), inArray(restPeriods.restId, [...ids]))),
            ),
            ask("routine:sticker/", (ids) =>
              drizzle
                .select({ id: stickers.id })
                .from(stickers)
                .where(and(eq(stickers.owner, owner), inArray(stickers.id, [...ids]))),
            ),
            ask("record:emotion/", (ids) =>
              drizzle
                .select({ id: moods.id })
                .from(moods)
                .where(and(eq(moods.owner, owner), inArray(moods.id, [...ids]))),
            ),
            ask("record:photo/", (ids) =>
              drizzle
                .select({ id: photos.id })
                .from(photos)
                .where(and(eq(photos.owner, owner), inArray(photos.id, [...ids]))),
            ),
          ]).pipe(Effect.mapError(failed("read which subjects are held")));
          return held as ReadonlySet<string>;
        }),
        heldStickerSlots: Effect.fn("DataStoreD1.heldStickerSlots")(function* (owner, routineIds) {
          if (routineIds.length === 0) return new Set<string>();
          const rows = yield* drizzle
            .select({ routineId: stickers.routineId, on: stickers.on })
            .from(stickers)
            .where(and(eq(stickers.owner, owner), inArray(stickers.routineId, [...routineIds])))
            .pipe(Effect.mapError(failed("read the sticker places")));
          return new Set(rows.map((row) => `${row.routineId}|${row.on}`));
        }),
        restore: Effect.fn("DataStoreD1.restore")(function* (request) {
          const { owner, facts } = request;
          return yield* commit({
            owner,
            port: "data/Data",
            method: "imports.restore",
            key: request.key,
            input: { ids: facts.map((each) => each.id) },
            result: WrittenResult,
            plan: (head) =>
              Effect.gen(function* () {
                const has = (module: string) => facts.some((each) => each.module === module);
                const mapped = <A>(effect: Effect.Effect<A, unknown>) =>
                  effect.pipe(Effect.mapError(failed("read the rows a restore changes")));
                const scheduleBefore = has("schedule")
                  ? yield* mapped(scheduleWorld(drizzle, owner))
                  : undefined;
                const routineBefore = has("routine")
                  ? yield* mapped(routineWorld(drizzle, owner))
                  : undefined;
                const recordBefore = has("record")
                  ? yield* mapped(recordWorld(drizzle, owner))
                  : undefined;
                let schedule: World | undefined = scheduleBefore;
                let routine: RoutineWorld | undefined = routineBefore;
                let record: RecordWorld | undefined = recordBefore;
                const events: Array<NewEvent> = [];
                for (const each of facts) {
                  if (each.module === "schedule" && schedule !== undefined) {
                    const decoded = decodeEvent(each.fact);
                    if (Result.isFailure(decoded))
                      return yield* Effect.die(new Error(decoded.failure));
                    schedule = evolve(schedule, decoded.success);
                  } else if (each.module === "routine" && routine !== undefined) {
                    const decoded = decodeRoutineEvent(each.fact);
                    if (Result.isFailure(decoded))
                      return yield* Effect.die(new Error(decoded.failure));
                    routine = evolveRoutines(routine, decoded.success);
                  } else if (each.module === "record" && record !== undefined) {
                    const decoded = decodeRecordEvent(each.fact);
                    if (Result.isFailure(decoded))
                      return yield* Effect.die(new Error(decoded.failure));
                    record = evolveRecord(record, decoded.success);
                  }
                  events.push({
                    id: each.id,
                    type: each.fact.type as `${string}/${string}`,
                    subject: { kind: each.fact.subjectKind, id: each.fact.subjectId },
                    ...(each.fact.occurredAt === undefined
                      ? {}
                      : { occurredAt: each.fact.occurredAt }),
                    actor: each.actor,
                    schemaVersion: each.schemaVersion,
                    ...(each.fact.cause === "change" || each.fact.cause === "correction"
                      ? { cause: each.fact.cause }
                      : {}),
                    payload: each.fact.payload,
                  });
                }
                const statements: Array<SqlStatement> = [
                  ...(scheduleBefore === undefined || schedule === undefined
                    ? []
                    : scheduleChanges(drizzle, owner, scheduleBefore, schedule)),
                  ...(routineBefore === undefined || routine === undefined
                    ? []
                    : routineChanges(drizzle, owner, routineBefore, routine)),
                  ...(recordBefore === undefined || record === undefined
                    ? []
                    : recordChanges(drizzle, owner, recordBefore, record)),
                ];
                return {
                  events,
                  statements,
                  result: { head: head + events.length, written: events.length },
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
        }),
        recordImport: Effect.fn("DataStoreD1.recordImport")(function* (request) {
          const { owner } = request;
          const done = yield* commit({
            owner,
            port: "data/Data",
            method: "imports.recorded",
            key: request.key,
            input: { importId: request.importId },
            result: WrittenResult,
            plan: (head) =>
              Effect.gen(function* () {
                const made = yield* uuidV7;
                const data = {
                  importId: request.importId,
                  bundleOwner: request.bundleOwner,
                  exportedAt: request.exportedAt,
                  added: request.added,
                  alreadyThere: request.alreadyThere,
                  notEntered: request.notEntered,
                } satisfies typeof BundleImportedData.Type;
                return {
                  events: [
                    {
                      id: `evt_${made}`,
                      type: "data/BundleImported" as const,
                      subject: { kind: "import", id: request.importId },
                      occurredAt: request.day,
                      actor: owner,
                      schemaVersion: 1,
                      // failure-policy: an event's data is JSON by its own Schema: failing to encode it is a bug of the rule
                      payload: yield* encodeJson(data).pipe(Effect.orDie),
                    },
                  ],
                  statements: [],
                  result: { head: head + 1, written: 1 },
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
          return done.head;
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
