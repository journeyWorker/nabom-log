/**
 * The query cache's copy on the device: the reads TanStack Query holds are kept in the `queryCache` table of the person's
 * own store (`nabom:<owner>`, the one the device has open) so a closed app shows its last read. A read is a row of its
 * own (`q:<queryHash>`), so a read that lands writes that row and no other, and a window that opens reads rows back;
 * beside them is one small row, who read them, with which version of the contract and when the app was last opened. At
 * the next open `prepareCache` decides from that row whether the copy may be read (decisions D27, ADR 0008 decision 10):
 *
 * - another version of the contract than the app's: the copy is dropped, never read;
 * - not the person the device last had signed in, or nobody (a sign-out, the server's 401/403): dropped;
 * - not opened for 30 days and nothing waiting to go: dropped; with a write waiting it is kept, because a person
 *   with something to send is better served by what they last saw than by an empty screen.
 *
 * Only the reads are ever dropped here. The outbox, the refused writes, the photos waiting and the drafts are other
 * tables and nothing in this file touches them. With no mark of who was last here there is no store open, so there is
 * nothing to read, keep or drop.
 *
 * The installed app and every tab each hold their own cache in memory and all save into these rows. A row keeps the
 * read made last, whichever window made it (`keeps`, inside the transaction that writes): a window that holds an older
 * read of a day (a tab left behind, an app that was not told of a write another window or device sent) must not put it
 * over what another window read after the write. Which read was made last is told by the server's order, never by a
 * clock: how far the person's journal had reached when the server made it (`readHead`), which the answer of every read
 * of the person's says. A device's clock can be put back, and a read made after a write would then look older than the
 * copy and never be saved. The rows are the app's own: they are written as the reads are held and read back as they were
 * written, never checked against a schema (what comes from the server was checked when it came).
 *
 * Beside them are the writes the server applied that the reads may not have yet (`settling.ts`), a row each
 * (`nabom-applied-writes:<key>`): a page drawn again before they were read back (the app drawn again for a new build while
 * the server answered no read: QA 2026.12.03-9 P2-4, D82) brings them back with the reads, and draws them over the reads
 * it brought back until a read of its own has them, as the page before did. A window writes the row of a write it keeps
 * and deletes the rows of the ones it lets go, and no other: the windows of the device each keep their own, and one that
 * holds none of them never takes another's (code review 2026.12.04-1 arch-041-03). A row says how far the journal had
 * reached with its write, and goes only once the reads kept here that the write touches were asked from there on
 * (code review 2026.12.04-2 arch-042-01). They go with the reads.
 */
import { CONTRACT_VERSION } from "@nabom/contract";
import {
  hydrate,
  type DehydratedState,
  type Query,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { Duration, Effect, Result, Schema } from "effect";
import { hearHead } from "../api/journal-head.ts";
import { openStore, openStoreOf, type CacheRow, type NabomDb } from "../outbox/db.ts";
import {
  holdBroughtBack,
  onAppliedChange,
  readBroughtBack,
  readHead,
  type AppliedChange,
  type AppliedRow,
  type AppliedWrite,
} from "../outbox/settling.ts";
import { holdWhile } from "../pwa/index.ts";
import {
  afterDelay,
  type BrowserOperationError,
  encodeJsonSync,
  monotonicMillis,
  nowMillis,
  runBrowser,
  tryPromise,
} from "../runtime/index.ts";
import { reportHandled, STORE_GONE } from "../telemetry/index.ts";
import { lastViewer } from "./device.ts";

export const CACHE_VERSION = String(CONTRACT_VERSION);
/** How long a copy that nothing was sent from stays on a device nobody opens. */
export const KEEP_FOR = Duration.days(30);

/** The row of a read is `q:<queryHash>`. */
const READ_ROW = "q:";
/** Where the whole copy was one row (the app of before): it is split into rows at the first open. */
const OLD_COPY_KEY = "nabom-query-cache";
const META_KEY = "nabom-query-meta";
/** The rows of the writes the server applied that the copied reads may lack (`settling.ts`): this, then the write's key. */
const APPLIED_ROW = "nabom-applied-writes";
const appliedRowKey = (key: string): string => `${APPLIED_ROW}:${key}`;
/** The row of one: what a row that cannot be read as it was written (a row of before the journal's place was kept) is no write. */
const decodeApplied = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({
      seq: Schema.optionalKey(Schema.Finite),
      key: Schema.String,
      owner: Schema.String,
      operation: Schema.String,
      input: Schema.Unknown,
      createdAt: Schema.Finite,
      head: Schema.Finite,
    }),
  ),
);
/** The reads that land are saved together, at most once in this long. */
const SAVE_WAIT = Duration.seconds(1);
/** The longest a restore holds the thread of the screen before it lets it draw. */
const SLICE = Duration.millis(8);

const decodeMeta = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({ owner: Schema.String, version: Schema.String, openedAt: Schema.Finite }),
  ),
);

type Meta = typeof decodeMeta extends (input: never) => infer R
  ? R extends Result.Result<infer A, unknown>
    ? A
    : never
  : never;

const readMetaEffect = (store: NabomDb): Effect.Effect<Meta | undefined, BrowserOperationError> =>
  tryPromise(() => store.queryCache.get(META_KEY)).pipe(
    Effect.map((row) => {
      if (row === undefined) return undefined;
      const decoded = decodeMeta(row.value);
      return Result.isSuccess(decoded) ? decoded.success : undefined;
    }),
  );

const writeMeta = (store: NabomDb, meta: Meta): Promise<unknown> =>
  store.queryCache.put({ key: META_KEY, value: encodeJsonSync(meta) });

const readRowKey = (queryHash: string): string => `${READ_ROW}${queryHash}`;

/**
 * The row a read is kept as: what it holds, how far the journal had reached when it was asked (`head`, the one thing
 * the rows are compared by) and when this device read it (`at`, only to let go of a row nobody read for `KEEP_FOR`).
 */
export const rowOf = (query: Query): CacheRow => ({
  key: readRowKey(query.queryHash),
  at: query.state.dataUpdatedAt,
  head: readHead(query),
  value: encodeJsonSync({
    queryKey: query.queryKey,
    queryHash: query.queryHash,
    state: {
      data: query.state.data,
      dataUpdateCount: query.state.dataUpdateCount,
      dataUpdatedAt: query.state.dataUpdatedAt,
    },
  }),
});

/**
 * Whether `mine` is to replace the row `held` (the one another window, or this one before, saved): the read asked last
 * stays, `mine` when they were asked at the same point of the journal. A row of before this order (no `head`) is
 * replaced. Pure.
 */
export const keeps = (held: CacheRow | undefined, mine: CacheRow): boolean =>
  (held?.head ?? 0) <= (mine.head ?? 0);

/** One read as its row holds it: the data is kept as it was written and never looked into (it was checked when it came from the server). */
const SavedRead = Schema.Struct({
  queryKey: Schema.Array(Schema.Unknown),
  queryHash: Schema.String,
  state: Schema.Struct({
    data: Schema.Unknown,
    dataUpdateCount: Schema.Finite,
    dataUpdatedAt: Schema.Finite,
  }),
});
const decodeRow = Schema.decodeUnknownResult(Schema.fromJsonString(SavedRead));

/**
 * What `hydrate` takes of a row: a read that was made, as it was, and as old as it is by the device's clock, but never
 * younger than now (a clock put back would make it fresh for as long as the clock is behind). Whether the journal went on
 * since it was made is the server's to say: the reads of the journal behind the head the page hears are asked again
 * (`askBehindJournal`, `shared/sync/touched.ts`). A row that cannot be read is no read.
 */
const readOf = (value: string): DehydratedState["queries"][number] | undefined => {
  const decoded = decodeRow(value);
  if (!Result.isSuccess(decoded)) return undefined;
  const saved = decoded.success;
  const madeAt = Math.min(saved.state.dataUpdatedAt, nowMillis());
  return {
    queryKey: saved.queryKey,
    queryHash: saved.queryHash,
    dehydratedAt: madeAt,
    state: {
      ...saved.state,
      dataUpdatedAt: madeAt,
      error: null,
      errorUpdateCount: 0,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      fetchMeta: null,
      isInvalidated: false,
      status: "success",
      fetchStatus: "idle",
    },
  };
};

/** Puts the reads that changed into their rows, each only when it is the latest made, and stamps the copy as opened now. */
const saveRows = (queries: ReadonlyArray<Query>): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      // nobody is signed in (a sign-out, the server's 401/403): a read still on its way is not kept for no one; and only
      // into the store of the person it is read for, never into one the device has open for someone else
      const owner = lastViewer()?.id;
      const store = owner === undefined ? undefined : openStoreOf(owner);
      if (owner === undefined || store === undefined) return;
      const mine = queries.map(rowOf);
      yield* tryPromise(() =>
        store.transaction("rw", store.queryCache, () =>
          store.queryCache.bulkGet(mine.map((row) => row.key)).then((held) => {
            const latest = mine.filter((row, index) => keeps(held[index], row));
            const stamp = (): Promise<unknown> =>
              writeMeta(store, { owner, version: CACHE_VERSION, openedAt: nowMillis() });
            return latest.length > 0 ? store.queryCache.bulkPut(latest).then(stamp) : stamp();
          }),
        ),
      ).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)));
    }),
  );

/** Whether the write `operation` can change what a read (named by its query key) shows (`touches`, `shared/sync/touched.ts`). */
export type Touches = (operation: string, read: { readonly queryKey: QueryKey }) => boolean;

/**
 * The name of the read a read's row keeps (`plan-items.list`), from the row's key alone: the key is `q:` and the read's
 * query hash, which TanStack Query writes as the query key in JSON, the name first. The row's value (the whole answer)
 * is not looked into. None for a key that is not so.
 */
const READ_NAME = /^q:\["((?:[^"\\]|\\.)*)"/;
const nameOfReadRow = (key: string): string | undefined => READ_NAME.exec(key)?.[1];

/**
 * What changed of the writes this window keeps for the reads, on the device: the rows of the ones kept (of the person the
 * device has open, without their places in this page's order) are written, and no other row is touched. The row of one
 * let go is deleted only once no read the device keeps that the write touches was asked before the journal reached it
 * (code review 2026.12.04-2 arch-042-01): the window lets go as soon as the reads it holds have the write, and those
 * reach their rows a moment later (`SAVE_WAIT_MS`), or never from a window that holds none of them. A page drawn again
 * meanwhile brings the write back with the older reads. Returns the ones let go whose rows stay, to be asked again.
 */
const keepApplied = (
  { kept, gone }: AppliedChange,
  touches: Touches,
): Promise<ReadonlyArray<AppliedRow>> =>
  runBrowser(
    Effect.gen(function* () {
      const owner = lastViewer()?.id;
      const store = owner === undefined ? undefined : openStoreOf(owner);
      if (owner === undefined || store === undefined) return [];
      const now = nowMillis();
      const rows = kept
        .filter((row) => row.owner === owner)
        .map(({ appliedIn: _place, ...row }) => ({
          key: appliedRowKey(row.key),
          value: encodeJsonSync(row),
          at: now,
        }));
      return yield* tryPromise(() =>
        store.transaction("rw", store.queryCache, () => {
          const waiting: Array<AppliedRow> = [];
          const putRows = (): Promise<ReadonlyArray<AppliedRow>> | ReadonlyArray<AppliedRow> =>
            rows.length > 0 ? store.queryCache.bulkPut(rows).then(() => waiting) : waiting;
          if (gone.length === 0) return putRows();
          return store.queryCache
            .where("key")
            .startsWith(READ_ROW)
            .toArray()
            .then((savedRows) => {
              /* how far the journal had reached for the oldest saved read of each name: a write lacks a name read before it */
              const oldest = new Map<string, number>();
              for (const row of savedRows) {
                const name = nameOfReadRow(row.key);
                if (name !== undefined)
                  oldest.set(name, Math.min(oldest.get(name) ?? Infinity, row.head ?? 0));
              }
              const lacking = (write: AppliedWrite): boolean =>
                [...oldest].some(
                  ([name, head]) =>
                    head < write.head && touches(write.operation, { queryKey: [name] }),
                );
              const going: Array<string> = [];
              for (const write of gone) {
                if (lacking(write)) waiting.push(write);
                else going.push(appliedRowKey(write.key));
              }
              return going.length > 0
                ? store.queryCache.bulkDelete(going).then(() => putRows())
                : putRows();
            });
        }),
      ).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)));
    }),
  );

export interface KeptReads {
  /** Saves what changed at once: for the moment the app goes to the back or away, when there may be no later save. */
  readonly saveNow: () => Promise<void>;
  /** Stops keeping: what landed and waits is saved now, and nothing that lands or changes from now on is saved by it. */
  readonly stop: () => void;
}

/**
 * Keeps the reads on the device as they land: a read that landed is saved a moment later (with the ones that landed in
 * that moment), and only the reads that landed and `kept` says are for the device, never the whole cache. A read that
 * `kept` leaves out is in no row, which is the point: the screen that asks it again reads it. The writes the server
 * applied that this window keeps for its reads are kept with them, as they change; one it let go of whose saved reads
 * lack it yet (`touches` names them) goes from the device once the reads saved after it have it.
 */
export const keepReadsOnDevice = (
  client: QueryClient,
  kept: (query: Query) => boolean,
  touches: Touches,
): KeptReads => {
  const changed = new Map<string, Query>();
  /* the writes let go of whose rows stay for the saved reads that lack them, by key */
  const waiting = new Map<string, AppliedRow>();
  let cancelTimer: (() => void) | undefined;
  /* the page is not drawn again while they are being kept (`holdWhile`): drawn again, it brings them back */
  const keepChange = (change: AppliedChange): Promise<void> =>
    runBrowser(
      tryPromise(() => holdWhile(keepApplied(change, touches))).pipe(
        Effect.tap((keptWaiting) =>
          Effect.sync(() => {
            for (const write of keptWaiting) waiting.set(write.key, write);
          }),
        ),
        Effect.asVoid,
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          Effect.sync(() => {
            // a write whose row did not go is not brought back by a page drawn again, which reads it as a page of before D82 did
            reportHandled("read-cache", cause, STORE_GONE);
          }),
        ),
      ),
    );
  const saveNow = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        cancelTimer?.();
        cancelTimer = undefined;
        const queries = [...changed.values()].filter(
          (query) => query.state.data !== undefined && kept(query),
        );
        changed.clear();
        if (queries.length === 0) return;
        const saved = yield* tryPromise(() => saveRows(queries)).pipe(
          Effect.as(true),
          // failure-policy: a save that did not go leaves the rows as they were; the next read that lands saves it again
          Effect.catchTag("BrowserOperationError", () => Effect.succeed(false)),
        );
        if (!saved) return;
        /* the reads saved now may be the last that lacked a write this window let go of: only the writes they touch are
           asked of the device again */
        const gone = [...waiting.values()].filter((write) =>
          queries.some((query) => touches(write.operation, query)),
        );
        if (gone.length === 0) return;
        for (const write of gone) waiting.delete(write.key);
        yield* tryPromise(() => keepChange({ kept: [], gone })).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        );
      }),
    );
  const stopReads = client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    changed.set(event.query.queryHash, event.query);
    cancelTimer ??= afterDelay(SAVE_WAIT, () => void saveNow());
  });
  const stopApplied = onAppliedChange((change) => {
    /* a write kept again is not this window's to let go of from the device */
    for (const write of change.kept) waiting.delete(write.key);
    void keepChange(change);
  });
  return {
    saveNow,
    stop: () => {
      void saveNow();
      stopReads();
      stopApplied();
    },
  };
};

/** The copy of the app of before: one row that holds every read; only the reads' names and moments are looked at. */
const OldRead = Schema.Struct({
  queryHash: Schema.String,
  queryKey: Schema.Array(Schema.Unknown),
  state: Schema.Struct({
    data: Schema.Unknown,
    dataUpdatedAt: Schema.Finite,
    dataUpdateCount: Schema.optionalKey(Schema.Finite),
  }),
});
const decodeOldRead = Schema.decodeUnknownResult(OldRead);
const decodeOldCopy = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({ clientState: Schema.Struct({ queries: Schema.Array(Schema.Unknown) }) }),
  ),
);

/**
 * The app of before kept every read in one row: it is split into rows, once, and that row goes. Its reads fill only the
 * rows there are not (nothing says how far the journal had reached when they were asked). A copy that cannot be read is
 * let go, as a copy of another version is.
 */
const splitOldCopyEffect = (store: NabomDb): Effect.Effect<void, BrowserOperationError> =>
  Effect.gen(function* () {
    const old = yield* tryPromise(() => store.queryCache.get(OLD_COPY_KEY));
    if (old === undefined) return;
    const rows: Array<CacheRow> = [];
    const copy = decodeOldCopy(old.value);
    for (const each of Result.isSuccess(copy) ? copy.success.clientState.queries : []) {
      const read = decodeOldRead(each);
      if (!Result.isSuccess(read)) continue;
      const saved = read.success;
      rows.push({
        key: readRowKey(saved.queryHash),
        at: saved.state.dataUpdatedAt,
        value: encodeJsonSync({
          queryKey: saved.queryKey,
          queryHash: saved.queryHash,
          state: {
            data: saved.state.data,
            dataUpdateCount: saved.state.dataUpdateCount ?? 1,
            dataUpdatedAt: saved.state.dataUpdatedAt,
          },
        }),
      });
    }
    yield* tryPromise(() =>
      store.transaction("rw", store.queryCache, () =>
        store.queryCache
          .bulkGet(rows.map((row) => row.key))
          .then((held) =>
            store.queryCache.bulkPut(rows.filter((_row, index) => held[index] === undefined)),
          )
          .then(() => store.queryCache.delete(OLD_COPY_KEY)),
      ),
    );
  });

/**
 * Brings the reads back from their rows into `client`, a slice of a few milliseconds at a time so the screen is drawn
 * between them. A row older than `KEEP_FOR` is let go instead. A read this page has already made or written stays as it
 * is: whatever the clocks say, it is not older than a copy kept before the page opened. The rows say how far the
 * journal had reached when they were asked: every read asked from now on has at least that.
 */
export const bringReadsBack = (client: QueryClient): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const store = openStore()?.store;
      if (store === undefined) return;
      yield* splitOldCopyEffect(store);
      /* the writes the reads may lack are held before any read is asked: every read this page asks has them, in the order
         they were put on the device; a row that cannot be read as one is no write and goes, and so does one kept longer than
         a read is (`KEEP_FOR`): the reads it was kept for have gone too */
      const owner = lastViewer()?.id;
      const now = nowMillis();
      const brought: Array<AppliedWrite> = [];
      const dropped: Array<string> = [];
      const appliedRows = yield* tryPromise(() =>
        store.queryCache.where("key").startsWith(APPLIED_ROW).toArray(),
      );
      const keepFor = Duration.toMillis(KEEP_FOR);
      for (const row of appliedRows) {
        const decoded = decodeApplied(row.value);
        if (Result.isFailure(decoded) || now - (row.at ?? 0) > keepFor) dropped.push(row.key);
        else if (decoded.success.owner === owner) brought.push(decoded.success);
      }
      if (dropped.length > 0) yield* tryPromise(() => store.queryCache.bulkDelete(dropped));
      holdBroughtBack(
        brought.toSorted(
          (one, other) =>
            (one.seq ?? Infinity) - (other.seq ?? Infinity) || one.createdAt - other.createdAt,
        ),
      );
      const rows = yield* tryPromise(() =>
        store.queryCache.where("key").startsWith(READ_ROW).toArray(),
      );
      const gone = new Set(
        rows.filter((row) => now - (row.at ?? 0) > keepFor).map((row) => row.key),
      );
      if (gone.size > 0) yield* tryPromise(() => store.queryCache.bulkDelete([...gone]));
      const cache = client.getQueryCache();
      const sliceBudget = Duration.toMillis(SLICE);
      let from = monotonicMillis();
      for (const row of rows) {
        if (gone.has(row.key)) continue;
        hearHead(row.head);
        const read = readOf(row.value);
        if (read !== undefined && cache.get(read.queryHash)?.state.data === undefined) {
          hydrate(client, { mutations: [], queries: [read] });
          const query = cache.get(read.queryHash);
          if (query !== undefined) readBroughtBack(query, row.head ?? 0);
        }
        if (monotonicMillis() - from > sliceBudget) {
          yield* Effect.sleep(Duration.zero);
          from = monotonicMillis();
        }
      }
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

/** Lets go of every row (and the copy of before) and the mark of whose they are. */
export const forgetSavedReads = (): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const store = openStore()?.store;
      if (store === undefined) return;
      yield* tryPromise(() =>
        store.transaction("rw", store.queryCache, () =>
          store.queryCache
            .where("key")
            .startsWith(READ_ROW)
            .delete()
            .then(() => store.queryCache.delete(OLD_COPY_KEY))
            .then(() => store.queryCache.delete(META_KEY))
            .then(() => store.queryCache.where("key").startsWith(APPLIED_ROW).delete()),
        ),
      ).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)));
    }),
  );

export type CacheVerdict = "restore" | "drop";

/** Whether the copy that `meta` describes may be read by `viewer` now. Pure: the rules above, once. */
export const verdictOf = (input: {
  readonly meta: Meta | undefined;
  readonly viewer: string | undefined;
  readonly now: number;
  /** A write of the copy's owner waits on the device. */
  readonly waiting: boolean;
}): CacheVerdict => {
  const { meta, viewer, now, waiting } = input;
  if (meta === undefined || meta.version !== CACHE_VERSION) return "drop";
  if (viewer === undefined || meta.owner !== viewer) return "drop";
  if (now - meta.openedAt > Duration.toMillis(KEEP_FOR) && !waiting) return "drop";
  return "restore";
};

/**
 * Decides what to do with the copy on the device before the first screen asks for anything, drops it when it is not to
 * be read and otherwise stamps it as opened now. Returns what was decided.
 */
export const prepareCache = (): Promise<CacheVerdict> =>
  runBrowser(
    Effect.gen(function* () {
      const store = openStore()?.store;
      if (store === undefined) return "drop" as const;
      const meta = yield* readMetaEffect(store);
      let waiting = false;
      if (meta !== undefined) {
        const outboxCount = yield* tryPromise(() =>
          store.outbox.where("owner").equals(meta.owner).count(),
        );
        const photoCount = yield* tryPromise(() =>
          store.photos.where("owner").equals(meta.owner).count(),
        );
        waiting = outboxCount + photoCount > 0;
      }
      const verdict = verdictOf({ meta, viewer: lastViewer()?.id, now: nowMillis(), waiting });
      if (verdict === "drop") yield* tryPromise(() => forgetSavedReads());
      else if (meta !== undefined)
        yield* tryPromise(() => writeMeta(store, { ...meta, openedAt: nowMillis() }));
      return verdict;
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );
