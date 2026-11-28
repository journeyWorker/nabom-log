/**
 * The query cache's copy on the device: TanStack Query's cache is kept in the `queryCache` table of the person's own
 * store (`nabom:<owner>`, the one the device has open) so a closed app shows its last read. Beside it is one small row,
 * who read it, with which version of the contract and when the app was last opened. At the next open `prepareCache`
 * decides from that row whether the copy may be read (decisions D27, ADR 0008 decision 10):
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
 * The installed app and every tab each hold their own cache in memory and all save it into this one row. A save keeps,
 * of every read, the one made last, whichever window made it (`mergeReads`, inside the transaction that writes): a
 * window that holds an older read of a day (a tab left behind, an app that was not told of a write another window sent)
 * saves it with the rest of its cache and must not put it over what another window read after the write.
 */
import { CONTRACT_VERSION } from "@nabom/contract";
import { Result, Schema } from "effect";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import type { AsyncStorage } from "@tanstack/react-query-persist-client";
import { openStore, openStoreOf, type NabomDb } from "../outbox/db.ts";
import { lastViewer } from "./device.ts";

export const CACHE_VERSION = String(CONTRACT_VERSION);
const DAY = 24 * 60 * 60 * 1000;
/** How long a copy that nothing was sent from stays on a device nobody opens. */
export const KEEP_FOR = 30 * DAY;

const CLIENT_KEY = "nabom-query-cache";
const META_KEY = "nabom-query-meta";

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

const readMeta = async (store: NabomDb): Promise<Meta | undefined> => {
  const row = await store.queryCache.get(META_KEY);
  if (row === undefined) return undefined;
  const decoded = decodeMeta(row.value);
  return Result.isSuccess(decoded) ? decoded.success : undefined;
};

const writeMeta = (store: NabomDb, meta: Meta): Promise<unknown> =>
  store.queryCache.put({ key: META_KEY, value: JSON.stringify(meta) });

/** What is left of the rest of an object the copy holds: kept as it was written, never looked at. */
const Rest = [Schema.Record(Schema.String, Schema.Unknown)] as const;

/** One read of a saved copy: only its name and the moment it was read are looked at, the rest of it is kept as written. */
const SavedRead = Schema.StructWithRest(
  Schema.Struct({
    queryHash: Schema.String,
    state: Schema.StructWithRest(Schema.Struct({ dataUpdatedAt: Schema.Finite }), Rest),
  }),
  Rest,
);

/** A copy TanStack's `persistQueryClientSave` made: the version it was made for, and the reads in it. */
const decodeSaved = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.StructWithRest(
      Schema.Struct({
        buster: Schema.String,
        clientState: Schema.StructWithRest(
          Schema.Struct({ queries: Schema.Array(SavedRead) }),
          Rest,
        ),
      }),
      Rest,
    ),
  ),
);

/**
 * The copy to keep when `mine` is saved over `held`, the copy another window (or this one, before) saved: the reads of
 * both, and of each read the one made last (`mine` when they were made at the same moment). A read of `held` older
 * than `KEEP_FOR` is let go, as one of `mine` is (`query-client.ts`). `mine` as it is when either is not a copy of this
 * version: there is nothing to keep of what cannot be read. Pure.
 */
export const mergeReads = (held: string | undefined, mine: string, now: number): string => {
  const before = held === undefined ? undefined : decodeSaved(held);
  const after = decodeSaved(mine);
  if (before === undefined || !Result.isSuccess(before) || !Result.isSuccess(after)) return mine;
  if (before.success.buster !== after.success.buster) return mine;
  const latest = new Map<string, (typeof SavedRead)["Type"]>();
  for (const read of before.success.clientState.queries)
    if (now - read.state.dataUpdatedAt <= KEEP_FOR) latest.set(read.queryHash, read);
  for (const read of after.success.clientState.queries) {
    const kept = latest.get(read.queryHash);
    if (kept === undefined || kept.state.dataUpdatedAt <= read.state.dataUpdatedAt)
      latest.set(read.queryHash, read);
  }
  return JSON.stringify({
    ...after.success,
    clientState: { ...after.success.clientState, queries: [...latest.values()] },
  });
};

const storage: AsyncStorage<string> = {
  getItem: async (key) => (await openStore()?.store.queryCache.get(key))?.value ?? null,
  setItem: async (key, value) => {
    // nobody is signed in (a sign-out, the server's 401/403): a read still on its way is not kept for no one; and only
    // into the store of the person it is read for, never into one the device has open for someone else
    const owner = lastViewer()?.id;
    const store = owner === undefined ? undefined : openStoreOf(owner);
    if (owner === undefined || store === undefined) return;
    await store.transaction("rw", store.queryCache, async () => {
      const held = await store.queryCache.get(key);
      await store.queryCache.put({ key, value: mergeReads(held?.value, value, Date.now()) });
      await writeMeta(store, { owner, version: CACHE_VERSION, openedAt: Date.now() });
    });
  },
  removeItem: async (key) => {
    const store = openStore()?.store;
    if (store === undefined) return;
    await store.transaction("rw", store.queryCache, async () => {
      await store.queryCache.delete(key);
      await store.queryCache.delete(META_KEY);
    });
  },
};

/** Saves the cache at most once a second (TanStack's default wait between saves): every read that lands is a change. */
export const queryPersister = createAsyncStoragePersister({ key: CLIENT_KEY, storage });

/** Saves at once, with no wait after the last save: for the moment the app goes to the back or away, when there may be no later save. */
export const closingPersister = createAsyncStoragePersister({
  key: CLIENT_KEY,
  storage,
  throttleTime: 0,
});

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
  if (now - meta.openedAt > KEEP_FOR && !waiting) return "drop";
  return "restore";
};

/**
 * Decides what to do with the copy on the device before the first screen asks for anything, drops it when it is not to
 * be read and otherwise stamps it as opened now. Returns what was decided.
 */
export const prepareCache = async (): Promise<CacheVerdict> => {
  const store = openStore()?.store;
  if (store === undefined) return "drop";
  const meta = await readMeta(store);
  const waiting =
    meta !== undefined &&
    (await store.outbox.where("owner").equals(meta.owner).count()) +
      (await store.photos.where("owner").equals(meta.owner).count()) >
      0;
  const verdict = verdictOf({ meta, viewer: lastViewer()?.id, now: Date.now(), waiting });
  if (verdict === "drop") await queryPersister.removeClient();
  else if (meta !== undefined) await writeMeta(store, { ...meta, openedAt: Date.now() });
  return verdict;
};
