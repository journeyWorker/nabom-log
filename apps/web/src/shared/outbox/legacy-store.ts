/**
 * The one-time clearing out of the old single database.
 *
 * Until 2026-11-27 the whole device kept one database, `nabom`, with every person's rows in it. Now each person has
 * their own (`nabom:<owner>`, `db.ts`). The first time the app opens with the old one on the device, the rows of each
 * person are moved into that person's database and the old one is deleted. After that nothing reads it: this file is
 * not a way to keep using it.
 *
 * DELETE THIS FILE (with its export in `index.ts`, its call in `app/open-device.ts` and `test/legacy-store-dom.test.tsx`)
 * when no device can still hold `nabom`: every install of the app has opened a build that has this file. There are only
 * a few installs; once each is known to have updated and opened it once, a
 * `nabom` that is left is on a device nobody opens, and its rows are no one's to want.
 *
 * The move puts each row where it was, none over a row the person's own store already has: one that is cut short (the app
 * closed, a full disk) and begun again finds the rows it moved and leaves them, and the old database is deleted only
 * after every person's rows are in their own. While a tab of the build before this one holds the old database open, the
 * app does not move or delete anything and opens anyway (`moveLegacyStore` says `held`); the move is made by the first
 * open after that tab is closed, ahead of what the app wrote meanwhile. The app does not wait for the move for long
 * (`app/open-device.ts`): one it stopped waiting for is let go (`giveUp`) and left to the next open.
 */
import Dexie, { type EntityTable, type Table } from "dexie";
import { Effect, Result, Schema } from "effect";
import { BrowserOperationError, runBrowser, tryPromise } from "../runtime/index.ts";
import {
  connectStore,
  type CacheRow,
  type DraftRow,
  type PhotoRow,
  type StoredOutboxRow,
  type StoredRejectedRow,
} from "./db.ts";
import { photoBytes } from "./photos.ts";

const LEGACY = "nabom";
/** The row of the query cache that says whose it is (`auth/persist.ts`); it is the only row there with an owner. */
const CACHE_META = "nabom-query-meta";

type LegacyPhoto = Omit<PhotoRow, "image" | "thumbnail"> & {
  readonly image: Blob;
  readonly thumbnail: Blob;
};

class LegacyDb extends Dexie {
  declare outbox: EntityTable<StoredOutboxRow, "seq">;
  declare rejected: EntityTable<StoredRejectedRow, "id">;
  declare queryCache: EntityTable<CacheRow, "key">;
  declare photos: EntityTable<LegacyPhoto, "id">;
  declare drafts: Table<DraftRow, [string, string]>;
}

/** The old database as it was last shaped (its second version), so it opens as it is on the device. */
const openLegacy = (): LegacyDb => {
  const legacy = new LegacyDb(LEGACY);
  legacy.version(1).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
  });
  legacy.version(2).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
    photos: "id, owner",
    drafts: "[owner+key]",
  });
  // another connection (a second tab opening at the same time) deletes the database: this one lets go for good, and does not open it again to make an empty one
  legacy.on("versionchange", () => {
    legacy.close();
    return false;
  });
  return legacy;
};

interface Rows {
  readonly outbox: Array<StoredOutboxRow>;
  readonly rejected: Array<StoredRejectedRow>;
  readonly photos: Array<LegacyPhoto>;
  readonly drafts: Array<DraftRow>;
  readonly queryCache: Array<CacheRow>;
}

const decodeMetaOwner = Schema.decodeUnknownResult(
  Schema.fromJsonString(Schema.Struct({ owner: Schema.String })),
);

const emptyRows = (): Rows => ({
  outbox: [],
  rejected: [],
  photos: [],
  drafts: [],
  queryCache: [],
});

/** A person's id is what the rows name; one that names nobody (an empty text) has no database to go to. */
const named = (owner: unknown): owner is string => typeof owner === "string" && owner !== "";

/** Every row of the old database, put with the person it belongs to. The query cache is the person its meta row names. */
const sortedByOwner = (
  legacy: LegacyDb,
): Effect.Effect<ReadonlyMap<string, Rows>, BrowserOperationError> =>
  Effect.gen(function* () {
    const people = new Map<string, Rows>();
    const rowsOf = (owner: string): Rows => {
      const held = people.get(owner);
      if (held !== undefined) return held;
      const made = emptyRows();
      people.set(owner, made);
      return made;
    };
    const [outbox, rejected, photos, drafts, cache] = yield* Effect.all(
      [
        tryPromise(() => legacy.outbox.toArray()),
        tryPromise(() => legacy.rejected.toArray()),
        tryPromise(() => legacy.photos.toArray()),
        tryPromise(() => legacy.drafts.toArray()),
        tryPromise(() => legacy.queryCache.toArray()),
      ],
      { concurrency: "unbounded" },
    );
    for (const row of outbox) if (named(row.owner)) rowsOf(row.owner).outbox.push(row);
    for (const row of rejected) if (named(row.owner)) rowsOf(row.owner).rejected.push(row);
    for (const row of photos) if (named(row.owner)) rowsOf(row.owner).photos.push(row);
    for (const row of drafts) if (named(row.owner)) rowsOf(row.owner).drafts.push(row);
    const meta = cache.find((row) => row.key === CACHE_META);
    const decoded = meta === undefined ? undefined : decodeMetaOwner(meta.value);
    if (decoded !== undefined && Result.isSuccess(decoded) && named(decoded.success.owner))
      rowsOf(decoded.success.owner).queryCache.push(...cache);
    return people;
  });

/**
 * Where the moved rows of the outbox and of the refused ones are put: below every `seq` and `id` the person's own store
 * makes (it counts up from 1). The rows the old database had were written before any the app wrote since it opened
 * without waiting for the move (`held`, `giveUp`), so they go first, and none of the rows already there is put over.
 */
const BEFORE_OWN_ROWS = -(2 ** 32);

/** The rows of `rows` whose key the table does not hold yet: a row that is there is the person's newer one (a draft typed since), or the same one moved by an earlier try. */
const notHeld = <Row, Key>(
  table: { readonly bulkGet: (keys: Array<Key>) => Promise<Array<Row | undefined>> },
  rows: ReadonlyArray<Row>,
  keyOf: (row: Row) => Key,
): Promise<Array<Row>> =>
  table
    .bulkGet(rows.map(keyOf))
    .then((held) => rows.filter((_, index) => held[index] === undefined));

/**
 * The rows of one person are put in their own database, none over a row that is there. The outbox rows are told apart
 * by the key every try of a write sends, the drafts and the copy of the reads by theirs. `giveUp` is looked at as the
 * transaction begins: a move the app has stopped waiting for puts nothing.
 */
const moveTo = (
  owner: string,
  rows: Rows,
  giveUp: AbortSignal,
): Effect.Effect<void, BrowserOperationError> => {
  const store = connectStore(owner);
  return Effect.gen(function* () {
    const photos: Array<PhotoRow> = [];
    for (const row of rows.photos)
      photos.push({ ...row, ...(yield* tryPromise(() => photoBytes(row))) });
    yield* tryPromise(() =>
      store.transaction(
        "rw",
        [store.outbox, store.rejected, store.photos, store.drafts, store.queryCache],
        () => {
          giveUp.throwIfAborted();
          return store.outbox
            .toArray()
            .then((existing) => {
              const sent = new Set(existing.map((row) => row.key));
              return store.outbox.bulkPut(
                rows.outbox
                  .filter((row) => !sent.has(row.key))
                  .map((row) => ({ ...row, seq: BEFORE_OWN_ROWS + row.seq })),
              );
            })
            .then(() =>
              store.rejected.bulkPut(
                rows.rejected.map((row) => ({ ...row, id: BEFORE_OWN_ROWS + row.id })),
              ),
            )
            .then(() => store.photos.bulkPut(photos))
            .then(() =>
              notHeld(store.drafts, rows.drafts, (row): [string, string] => [row.owner, row.key]),
            )
            .then((drafts) => store.drafts.bulkPut(drafts))
            .then(() => notHeld(store.queryCache, rows.queryCache, (row) => row.key))
            .then((cache) => store.queryCache.bulkPut(cache))
            .then(() => undefined);
        },
      ),
    );
  }).pipe(Effect.ensuring(Effect.sync(() => store.close())));
};

/**
 * Whether a connection to the old database is open on the device and does not let go when asked: a tab of the build
 * before this one, which has no answer to another connection that wants the database changed or deleted. Deleting the
 * database then waits for that tab for as long as it lives, and a request cannot be taken back: it would delete the
 * database whenever the tab goes, with whatever that tab wrote in it meanwhile. So the question is asked with a change
 * that is undone as soon as it is allowed: a version above any the database has, whose upgrade is aborted. It is
 * allowed at once when nothing holds the database, and "blocked" says that something does.
 *
 * That request is not taken back either: it stays in the browser's queue of connections to `nabom` until the tab lets
 * go, then is undone and changes nothing. Until then every connection to `nabom` asked for after it, by this window or
 * another, waits behind it, so its own question is never answered: the caller does not wait for an answer for ever
 * (`moveLegacyStore`'s `giveUp`).
 */
const heldByOtherTab = (): Effect.Effect<boolean, BrowserOperationError> =>
  Effect.callback<boolean, BrowserOperationError>((resume) => {
    const asked = indexedDB.open(LEGACY, Number.MAX_SAFE_INTEGER);
    asked.onblocked = () => resume(Effect.succeed(true));
    asked.onupgradeneeded = () => {
      asked.transaction?.abort();
      resume(Effect.succeed(false));
    };
    // the abort ends the request with an error; any other end (no right to open, a version the browser refuses) is not an answer
    asked.onerror = () => {
      if (asked.error?.name !== "AbortError")
        resume(Effect.fail(new BrowserOperationError({ cause: asked.error })));
    };
  });

/**
 * Moves what the old single database holds into the databases of the people it belongs to, then deletes it. Nothing to
 * do when the device has none. A tab of the build before this one that still holds it open leaves it as it is (`held`):
 * nothing is moved, since that tab may still write in it, and the next open that finds it let go moves it all.
 *
 * `giveUp` is the app having stopped waiting (`app/open-device.ts`): it has opened the person's store and may write in
 * it, so from the moment it is aborted nothing more is moved or deleted, whichever step the move was at, and the
 * answer is `held`: the next open does what is left.
 */
export const moveLegacyStore = (giveUp: AbortSignal): Promise<"done" | "held"> =>
  runBrowser(
    Effect.gen(function* () {
      // the list of databases is not a connection to one: unlike a question asked of `nabom` itself (`heldByOtherTab`), it
      // is not left behind a change that waits for a tab to let go, so it answers when another window of the app has left
      // such a question. A browser without it (older than the ones the app runs on) is asked the other way, which `giveUp` bounds.
      const listed =
        typeof indexedDB.databases !== "function" ||
        (yield* tryPromise(() => indexedDB.databases())).some((each) => each.name === LEGACY);
      if (!listed) return "done" as const;
      if (giveUp.aborted) return "held" as const;
      const held = yield* heldByOtherTab();
      if (giveUp.aborted || held) return "held" as const;
      const legacy = openLegacy();
      const stopped = yield* Effect.gen(function* () {
        const people = yield* sortedByOwner(legacy);
        for (const [owner, rows] of people) {
          if (giveUp.aborted) return true;
          yield* moveTo(owner, rows, giveUp);
        }
        return false;
      }).pipe(Effect.ensuring(Effect.sync(() => legacy.close())));
      if (stopped || giveUp.aborted) return "held" as const;
      yield* tryPromise(() => Dexie.delete(LEGACY));
      return "done" as const;
    }).pipe(
      Effect.catchTag("BrowserOperationError", (err) =>
        giveUp.aborted ? Effect.succeed("held" as const) : Effect.die(err.cause),
      ),
    ),
  );
