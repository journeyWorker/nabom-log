import { D1Client } from "@effect/sql-d1/D1Client";
import { RecordRefused, type RecordReader, RecordStore, RecordWritten } from "@nabom/application";
import {
  DEFAULT_EMOTION_MAP,
  type DayState,
  type EmotionState,
  evolveRecord,
  type PhotoState,
  type RecordWorld,
  recordEventScopes,
} from "@nabom/domain";
import { and, eq, lt, sql } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { commit, type NewEvent, type SqlStatement } from "./commit.ts";
import { storeFailed } from "./errors.ts";
import { orderBy, whereOf } from "./query-sql.ts";
import {
  dayOfRow,
  emotionOfRow,
  photoOfRow,
  rowOfDay,
  rowOfEmotion,
  rowOfPhoto,
} from "./record-rows.ts";
import { dayEntries, moods, photos, uploads } from "./schema/record.ts";
import { uuidV7 } from "./uuid.ts";

const DAY_COLUMNS = { id: dayEntries.day, day: dayEntries.day };
const PHOTO_COLUMNS = { id: photos.id, day: photos.day };

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const PORT = "record/Record";

type Drizzle = SQLiteD1Drizzle.EffectSQLiteD1Database;

const keyed = <V>(states: ReadonlyArray<V>, key: (state: V) => string) =>
  states.map((state) => [key(state), state] as const);

/** The emotions the person has: the eight they started with, each as the rows say it is now, and the ones they added. */
const withStored = (stored: ReadonlyArray<EmotionState>): ReadonlyMap<string, EmotionState> =>
  new Map([...DEFAULT_EMOTION_MAP, ...keyed(stored, (each) => each.id)]);

/** The rows of one command: what it loaded, by key. The store folds the decision's events over them. */
const loaderOf = (drizzle: Drizzle, owner: string) => {
  let emotionRows: ReadonlyMap<string, EmotionState> = DEFAULT_EMOTION_MAP;
  let dayRows: ReadonlyMap<string, DayState> = new Map();
  let photoRows: ReadonlyMap<string, PhotoState> = new Map();
  let uploadIds: ReadonlySet<string> = new Set();
  const failed = (what: string) => (error: unknown) => storeFailed(`read ${what}`, error);
  const addPhotos = (states: ReadonlyArray<PhotoState>) => {
    photoRows = new Map([...photoRows, ...keyed(states, (each) => each.id)]);
  };
  const reader: RecordReader = {
    emotions: drizzle
      .select()
      .from(moods)
      .where(eq(moods.owner, owner))
      .pipe(
        Effect.flatMap((rows) => Effect.forEach(rows, (row) => emotionOfRow(row))),
        Effect.mapError(failed("the emotions")),
        Effect.map((states) => {
          emotionRows = withStored(states);
        }),
      ),
    day: (day) =>
      drizzle
        .select()
        .from(dayEntries)
        .where(and(eq(dayEntries.owner, owner), eq(dayEntries.day, day)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => dayOfRow(row))),
          Effect.mapError(failed("the day")),
          Effect.map((states) => {
            dayRows = new Map([...dayRows, ...keyed(states, (each) => each.day)]);
          }),
        ),
    photo: (id) =>
      drizzle
        .select()
        .from(photos)
        .where(and(eq(photos.owner, owner), eq(photos.id, id)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => photoOfRow(row))),
          Effect.mapError(failed("the photo")),
          Effect.map(addPhotos),
        ),
    photosOn: (day) =>
      drizzle
        .select()
        .from(photos)
        .where(and(eq(photos.owner, owner), eq(photos.day, day)))
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, (row) => photoOfRow(row))),
          Effect.mapError(failed("the photos of the day")),
          Effect.map(addPhotos),
        ),
    upload: (id) =>
      drizzle
        .select({ id: uploads.id })
        .from(uploads)
        .where(and(eq(uploads.owner, owner), eq(uploads.id, id)))
        .pipe(
          Effect.mapError(failed("the upload")),
          Effect.map((rows) => {
            uploadIds = new Set([...uploadIds, ...rows.map((row) => row.id)]);
          }),
        ),
    snapshot: (): RecordWorld => ({
      emotions: emotionRows,
      days: dayRows,
      photos: photoRows,
      uploads: uploadIds,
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
  before: RecordWorld,
  after: RecordWorld,
) => {
  const statements: Array<SqlStatement> = [];
  for (const [id, state] of after.emotions) {
    const row = rowOfEmotion(owner, state);
    const old = before.emotions.get(id);
    if (old !== undefined && !differs(row, rowOfEmotion(owner, old))) continue;
    const { owner: _o, id: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(moods)
        .values(row)
        .onConflictDoUpdate({ target: [moods.owner, moods.id], set })
        .toSQL(),
    );
  }
  for (const [day, state] of after.days) {
    const row = rowOfDay(owner, state);
    const old = before.days.get(day);
    if (old !== undefined && !differs(row, rowOfDay(owner, old))) continue;
    const { owner: _o, day: _d, ...set } = row;
    statements.push(
      drizzle
        .insert(dayEntries)
        .values(row)
        .onConflictDoUpdate({ target: [dayEntries.owner, dayEntries.day], set })
        .toSQL(),
    );
  }
  for (const day of before.days.keys())
    if (!after.days.has(day))
      statements.push(
        drizzle
          .delete(dayEntries)
          .where(and(eq(dayEntries.owner, owner), eq(dayEntries.day, day)))
          .toSQL(),
      );
  for (const [id, state] of after.photos) {
    const row = rowOfPhoto(owner, state);
    const old = before.photos.get(id);
    if (old !== undefined && !differs(row, rowOfPhoto(owner, old))) continue;
    const { owner: _o, id: _i, ...set } = row;
    statements.push(
      drizzle
        .insert(photos)
        .values(row)
        .onConflictDoUpdate({ target: [photos.owner, photos.id], set })
        .toSQL(),
    );
  }
  for (const id of before.photos.keys())
    if (!after.photos.has(id))
      statements.push(
        drizzle
          .delete(photos)
          .where(and(eq(photos.owner, owner), eq(photos.id, id)))
          .toSQL(),
      );
  return statements;
};

/** What makes an upload one the sweep may take: old, and never put on a day (a photo put on a day and taken off is kept, ADR 0010 decision 12). */
const STALE = (before: number) => [
  lt(uploads.uploadedAt, before),
  sql`NOT EXISTS (SELECT 1 FROM photos AS p WHERE p.owner = uploads.owner AND p.id = uploads.id)`,
  sql`NOT EXISTS (SELECT 1 FROM journal AS j WHERE j.owner = uploads.owner AND j.type = 'record/PhotoAttached' AND j.subject_id = uploads.id)`,
];

/**
 * The SQL facade of the days, the emotions, the photos and the uploads, and the journal's write path for them: a write
 * loads the rows the rule decides on, folds the decision's events over them and commits the events, the idempotency
 * record and the rows that changed in one batch.
 */
export const RecordStoreD1 = (db: D1Database): Layer.Layer<RecordStore> =>
  Layer.effect(
    RecordStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      return RecordStore.of({
        listDays: Effect.fn("RecordStoreD1.listDays")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(dayEntries)
            .where(and(eq(dayEntries.owner, owner), whereOf(DAY_COLUMNS, query)))
            .orderBy(...orderBy(DAY_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list days", error)));
          return yield* Effect.forEach(rows, (row) =>
            dayOfRow(row).pipe(Effect.mapError((error) => storeFailed("read a day", error))),
          );
        }),
        listEmotions: Effect.fn("RecordStoreD1.listEmotions")(function* (owner) {
          const rows = yield* drizzle
            .select()
            .from(moods)
            .where(eq(moods.owner, owner))
            .pipe(Effect.mapError((error) => storeFailed("list emotions", error)));
          const stored = yield* Effect.forEach(rows, (row) =>
            emotionOfRow(row).pipe(
              Effect.mapError((error) => storeFailed("read an emotion", error)),
            ),
          );
          return [...withStored(stored).values()];
        }),
        listPhotos: Effect.fn("RecordStoreD1.listPhotos")(function* (owner, query, count) {
          const rows = yield* drizzle
            .select()
            .from(photos)
            .where(and(eq(photos.owner, owner), whereOf(PHOTO_COLUMNS, query)))
            .orderBy(...orderBy(PHOTO_COLUMNS, query))
            .limit(count)
            .pipe(Effect.mapError((error) => storeFailed("list photos", error)));
          return yield* Effect.forEach(rows, (row) =>
            photoOfRow(row).pipe(Effect.mapError((error) => storeFailed("read a photo", error))),
          );
        }),
        findDay: Effect.fn("RecordStoreD1.findDay")(function* (owner, day) {
          const rows = yield* drizzle
            .select()
            .from(dayEntries)
            .where(and(eq(dayEntries.owner, owner), eq(dayEntries.day, day)))
            .pipe(Effect.mapError((error) => storeFailed("find a day", error)));
          const row = rows[0];
          return row === undefined
            ? undefined
            : yield* dayOfRow(row).pipe(
                Effect.mapError((error) => storeFailed("read a day", error)),
              );
        }),
        findUpload: Effect.fn("RecordStoreD1.findUpload")(function* (owner, id) {
          const rows = yield* drizzle
            .select()
            .from(uploads)
            .where(and(eq(uploads.owner, owner), eq(uploads.id, id)))
            .pipe(Effect.mapError((error) => storeFailed("find an upload", error)));
          const row = rows[0];
          return row === undefined
            ? undefined
            : {
                id: row.id,
                size: row.size,
                thumbnailSize: row.thumbnailSize,
                imageSha256: row.imageSha256,
                thumbnailSha256: row.thumbnailSha256,
                uploadedAt: row.uploadedAt,
              };
        }),
        staleUploads: Effect.fn("RecordStoreD1.staleUploads")(function* (before, limit) {
          const rows = yield* drizzle
            .select({ owner: uploads.owner, id: uploads.id })
            .from(uploads)
            .where(and(...STALE(before)))
            .limit(limit)
            .pipe(Effect.mapError((error) => storeFailed("find stale uploads", error)));
          return rows;
        }),
        claimUpload: Effect.fn("RecordStoreD1.claimUpload")(function* (owner, id, before) {
          const taken = yield* drizzle
            .delete(uploads)
            .where(and(eq(uploads.owner, owner), eq(uploads.id, id), ...STALE(before)))
            .returning({ id: uploads.id })
            .pipe(Effect.mapError((error) => storeFailed("claim an upload", error)));
          return taken.length > 0;
        }),
        saveUpload: Effect.fn("RecordStoreD1.saveUpload")(function* (owner, file) {
          const made = yield* drizzle
            .insert(uploads)
            .values({ owner, ...file })
            .onConflictDoNothing()
            .returning({ id: uploads.id })
            .pipe(Effect.mapError((error) => storeFailed("save an upload", error)));
          return made.length > 0;
        }),
        write: Effect.fn("RecordStoreD1.write")(function* (request, run) {
          const { owner } = request;
          return yield* commit({
            owner,
            port: PORT,
            method: request.method,
            key: request.key,
            input: request.input,
            result: RecordWritten,
            plan: (head) =>
              Effect.gen(function* () {
                const reader = loaderOf(drizzle, owner);
                const decision = yield* run(reader);
                if (decision.refused) return yield* new RecordRefused({ reason: decision.refusal });
                const before = reader.snapshot();
                let after = before;
                const events: Array<NewEvent> = [];
                const scopes = new Set<string>();
                for (const event of decision.events) {
                  after = evolveRecord(after, event);
                  for (const scope of recordEventScopes(event)) scopes.add(scope);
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
                    emotions: [...after.emotions.values()],
                    days: [...after.days.values()],
                    photos: [...after.photos.values()],
                  },
                };
              }),
          }).pipe(Effect.provideService(D1Client, client));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
