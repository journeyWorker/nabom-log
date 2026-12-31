/**
 * The device's store: one IndexedDB database for each person, `nabom:<owner>`, opened through Dexie (ADR 0008). What a
 * person wrote and the server has not got (the outbox, the photos waiting, the drafts), what the server refused of it,
 * and the copy of what they read all live in their own database. Another person on the device never opens it, so
 * cannot read it, and a sign-out that must leave nothing behind deletes the database whole (`eraseDeviceStore`).
 * Only this folder imports dexie.
 *
 * The app has one store open at a time, the one of the person the device is for (`openDeviceStore`): the last viewer
 * when the app opens, whoever the server says is signed in after. Every read and write of the store names its owner
 * (`deviceStore(owner)`) and is refused when that is not the open one, so a late write of a person who has gone (a
 * draft written as their page closes, a write that was in flight) fails instead of making their database again.
 */
import Dexie, { type EntityTable, type Table } from "dexie";
import { Data, Duration, Effect } from "effect";
import { type BrowserOperationError, runBrowser, tryPromise } from "../runtime/index.ts";

/** A write waiting to go: it was put here before the screen said it was received. */
export interface OutboxRow {
  readonly seq?: number;
  /** The key every retry sends; made when the command is put. */
  readonly key: string;
  /** Who wrote it: only this person's rows are sent. */
  readonly owner: string;
  readonly operation: string;
  readonly input: unknown;
  readonly createdAt: number;
  /** An attach whose command has never been sent (its files may have been): the server cannot have the photo on a day. */
  readonly unsent?: true;
  /**
   * The detach of a photo taken off while it was not known whether the server had it: no record of the person's, never
   * counted, listed or sent as anything else, and done with when the server has no such photo.
   */
  readonly ignoreMissing?: true;
  /** The day a detached photo stood on, which the detach itself does not name. */
  readonly day?: string;
}

/** A row of the line as the store holds it: `++seq` gives every one its number. */
export type StoredOutboxRow = OutboxRow & { readonly seq: number };

/** A write the server refused. The app never deletes one; the person does. */
export interface RejectedRow {
  readonly id?: number;
  readonly owner: string;
  readonly operation: string;
  readonly input: unknown;
  readonly code: string;
  readonly reason?: string;
  /** What the code is about when it names one (`Idempotency-Key` of a key the server cannot read the age of). */
  readonly field?: string;
  readonly message: string;
  readonly createdAt: number;
}

/** A refused row as the store holds it: `++id` gives every one its number. */
export type StoredRejectedRow = RejectedRow & { readonly id: number };

export interface CacheRow {
  readonly key: string;
  readonly value: string;
  /** For a saved read: when this device read it (`dataUpdatedAt`), only to let go of a row nobody read for a long time. */
  readonly at?: number;
  /** For a saved read: how far the person's journal had reached when it was asked, the one thing the rows are compared by. */
  readonly head?: number;
}

/**
 * A photo reduced on this device that the server has not got yet: its two JPEGs wait here, under the person who
 * picked it, until the outbox uploads them just before it attaches the photo to its day. Gone once uploaded.
 */
/** A photo waiting on the device, without its files: what a list of them holds (the files are read by the tile that draws one). */
export interface PhotoMeta {
  readonly id: string;
  readonly owner: string;
}

export interface PhotoFileBytes {
  readonly data: ArrayBuffer;
  readonly type: string;
}

/** New writes use bytes; a photo already queued by an earlier build may still hold a Blob. */
export type StoredPhotoFile = PhotoFileBytes | Blob;

export interface PhotoRow {
  readonly id: string;
  readonly owner: string;
  readonly image: StoredPhotoFile;
  readonly thumbnail: StoredPhotoFile;
  readonly createdAt: number;
  /** When its photo was taken off its day before it went up: the files are left for `되돌리기`, for a day. */
  readonly droppedAt?: number;
}

/** A picked file before reduction. The destination and original bytes belong to this account. */
export interface PhotoIntakeRow {
  readonly id: string;
  readonly input: { readonly id: string; readonly day: string; readonly today: string };
  readonly file: PhotoFileBytes;
}

/** Why a picked photo did not get on: not read, a format the device cannot open, too long to make small, not kept, or unknown. */
export type PhotoSlotFailure = "read" | "format" | "size" | "storage" | "other";

/**
 * A picked photo's place on its day, from the pick until the photo is on its way there or the person erases it
 * (`photo-slots.ts`).
 */
export interface PhotoSlotRow {
  /** The photo's id. */
  readonly id: string;
  readonly day: string;
  /** Where it stands among the photos of the day (`PhotoState.order`). */
  readonly order: number;
  /** The original is in `photoIntake`: the two are always changed together, in one transaction. */
  readonly original: boolean;
  readonly failed?: PhotoSlotFailure;
  /** With `failed: "read"` (all a build before this one knows of it): the app closed before the device kept the photo. */
  readonly closed?: true;
  /** The pick it is of: the unread places of one pick are filled together. None on a place an older build wrote. */
  readonly batch?: string;
}

/**
 * What a person was typing and the app has not turned into a write yet; written at every pause, under their name. A
 * text the server refused is kept here too, `refused`: it stays on the device as what the person wrote, and is not
 * sent again until they change it.
 */
export interface DraftRow {
  readonly owner: string;
  readonly key: string;
  readonly text: string;
  readonly refused?: true;
  readonly updatedAt: number;
}

const PREFIX = "nabom:";

/**
 * The name of a person's database. `owner` is the server's id of them, an opaque string (better-auth's are 32 letters
 * and digits, the mock's `usr_seed001`), not a `usr_…` id by contract. An IndexedDB name may hold any text; the
 * encoding keeps one id one name and no two ids the same name whatever they hold, and an empty id has none.
 */
export const storeNameOf = (owner: string): string => {
  if (owner === "") throw new Error("a store is a person's: the owner is empty");
  return `${PREFIX}${encodeURIComponent(owner)}`;
};

/** A person's database. Its tables are the stores `connectStore` declares, which Dexie puts on the instance. */
export class NabomDb extends Dexie {
  declare outbox: EntityTable<StoredOutboxRow, "seq">;
  declare rejected: EntityTable<StoredRejectedRow, "id">;
  declare queryCache: EntityTable<CacheRow, "key">;
  declare photos: EntityTable<PhotoRow, "id">;
  declare photoIntake: EntityTable<PhotoIntakeRow, "id">;
  declare photoSlots: EntityTable<PhotoSlotRow, "id">;
  declare drafts: Table<DraftRow, [string, string]>;
}

interface Open {
  readonly owner: string;
  readonly store: NabomDb;
}

let open: Open | undefined;

/**
 * A new connection to the database of `owner` (made if the device has none): whoever asks closes it. The app itself
 * goes through `openDeviceStore`; a move of rows between databases (`legacy-store.ts`) and a test ask for their own.
 *
 * The app never asks for a version based on the database it finds. Declare each schema change explicitly below so a
 * store made by this build opens at the same version in every window. Dexie closes connections when asked to upgrade;
 * a window that cannot answer (for example, a frozen window) would keep every connection behind that request waiting.
 */
export const connectStore = (owner: string): NabomDb => {
  const store = new NabomDb(storeNameOf(owner));
  store.version(1).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
    photos: "id, owner",
    drafts: "[owner+key]",
  });
  store.version(2).stores({ photoIntake: "id" });
  store.version(3).stores({ photoSlots: "id" });
  // another connection (a second tab signing out) deletes this database: this one is let go for good, and the window has
  // no store of that person any more. Dexie's own answer closes it too, but lets the next query open it again, which would
  // make an empty database in the place of the deleted one; its subscribers run last first, so this one runs before it and
  // returning false stops it
  store.on("versionchange", (event) => {
    if (event.newVersion !== null) return undefined;
    store.close();
    if (open?.store === store) open = undefined;
    return false;
  });
  // a connection that opened the database once and finds none the next time it opens (it was let go as the browser froze
  // the window, `watchFreezing`, and another window deleted the database meanwhile) does not make the person's database
  // again: it is theirs, and they have gone. The open is aborted, and the window has no store of them
  let opened = false;
  store.on("ready", () => {
    opened = true;
  });
  store.on("populate", () => {
    if (!opened) return;
    if (open?.store === store) open = undefined;
    throw new StoreClosed(owner);
  });
  return store;
};

/** The error of asking for the store of a person that is not the open one. */
export class StoreClosed extends Data.TaggedError("StoreClosed")<{ readonly message: string }> {
  constructor(owner: string) {
    super({ message: `the device's store is not open for ${owner}` });
  }
}

/** The error of a write that gave up waiting for the store to answer (`enqueue`): it was not kept, and is not kept when the store answers late. */
export class StoreSilent extends Data.TaggedError("StoreSilent")<{ readonly message: string }> {
  constructor(owner: string) {
    super({ message: `the device's store did not answer for ${owner}` });
  }
}

let letGoWhenFrozen = false;

/**
 * The browser freezes a window it keeps in the background, and a frozen window answers nothing: a connection it holds
 * cannot let go when another window asks to change or delete the database, and every connection made after that request
 * waits behind it until the frozen window is woken or closed. So the window lets go of its connection as the browser
 * freezes it; it opens again by itself at the first query after it wakes (Dexie's own reopening).
 */
const watchFreezing = (): void => {
  if (letGoWhenFrozen || typeof document === "undefined") return;
  letGoWhenFrozen = true;
  document.addEventListener("freeze", () => open?.store.close({ disableAutoOpen: false }));
};

/** The device's store is `owner`'s from now on: the one that was open is closed (it stays on the device), this one is opened when it is first asked. */
export const openDeviceStore = (owner: string): NabomDb => {
  watchFreezing();
  if (open?.owner === owner) return open.store;
  open?.store.close();
  const store = connectStore(owner);
  open = { owner, store };
  return store;
};

/** The store that is open and whose it is; none before the app knows whose device it is, and after the store is closed. */
export const openStore = (): Open | undefined => open;

/** The store of `owner` when it is the open one; none for anybody else, and for a person who has gone. */
export const openStoreOf = (owner: string): NabomDb | undefined =>
  open?.owner === owner ? open.store : undefined;

/** The open store, which must be `owner`'s: the one every read and write of a person goes through. */
export const deviceStore = (owner: string): NabomDb => {
  const store = openStoreOf(owner);
  if (store === undefined) throw new StoreClosed(owner);
  return store;
};

/** The open store is closed, nothing of it deleted. Nobody has a store until `openDeviceStore` again. */
export const closeDeviceStore = (): void => {
  open?.store.close();
  open = undefined;
};

const ERASE_WAIT = Duration.seconds(4);

/**
 * How long a sign-out waits for the browser to delete a database. The browser deletes it once every window has let go of
 * it, and a window that does not answer never does: the sign-out must not wait for that, and does not need to (`erase`
 * has emptied the database by then).
 */
export const ERASE_WAIT_MS = Duration.toMillis(ERASE_WAIT);

/**
 * Takes the database of `owner` off the device: emptied, then deleted. Emptying is one transaction of the connection
 * this window has, so it does not depend on any other window letting go, and nothing of the person can be read from the
 * database from then on; deleting waits for every other window to close theirs.
 */
const eraseEffect = (owner: string): Effect.Effect<void, BrowserOperationError> =>
  Effect.gen(function* () {
    if (open?.owner !== owner) {
      yield* tryPromise(() => Dexie.delete(storeNameOf(owner)));
      return;
    }
    const { store } = open;
    open = undefined;
    yield* tryPromise(() =>
      store.transaction("rw", store.tables, () =>
        Promise.all(store.tables.map((table) => table.clear())),
      ),
    ).pipe(
      // failure-policy: a store that cannot be emptied here (another window deleted it already) is deleted below all the same
      Effect.catchTag("BrowserOperationError", () => Effect.void),
    );
    yield* tryPromise(() => store.delete());
  });

/**
 * Deletes the database of `owner` whole, and closes it first when it is the open one: it is nobody's store from the
 * moment this is called. Resolves when the browser has deleted it, or after `ERASE_WAIT_MS` when a window that does not
 * answer keeps it from deleting (the database is empty by then, and the browser deletes it when that window lets go or
 * is closed). A person who signs in again after it has a new, empty database.
 */
export const eraseDeviceStore = (owner: string): Promise<void> =>
  runBrowser(
    eraseEffect(owner).pipe(
      Effect.timeoutOption(ERASE_WAIT),
      Effect.asVoid,
      Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause)),
    ),
  );
