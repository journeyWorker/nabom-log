/**
 * The write queue. `enqueue` returns after the row is on the device; `flush` sends the oldest row of the signed-in
 * person, one at a time, each with the key it was given. What it does with an answer is decided here once.
 *
 * A photo goes through the same line: the row that attaches it to a day (`photos.attach`) is the one that is waiting,
 * and its files wait in the `photos` table under the person who picked them. Just before that row is sent the files
 * are uploaded (`POST /v1/photos`) and dropped from the device, so the attach is always after the upload, in the
 * order the photos were picked, with the same retry, the same sign-out stop and the same refusal as any other row.
 */
import type { Transaction } from "dexie";
import { ApiError, endsSession, NetworkError, UNSUPPORTED_CODE } from "../api/errors.ts";
import { send, upload } from "../api/call.ts";
import { photoForm } from "../api/files.ts";
import { clearProgress, noteProgress } from "./photo-progress.ts";
import { WRITE_OPERATIONS, type WriteInput, type WriteName } from "../api/operations.ts";
import { PHOTO_UPLOAD_PATH } from "../api/operations-record.ts";
import { uuidv7 } from "../lib/ids.ts";
import { reportPhotoFailure } from "../telemetry/index.ts";
import {
  deviceStore,
  openStoreOf,
  StoreSilent,
  type NabomDb,
  type OutboxRow,
  type PhotoRow,
} from "./db.ts";
import { keepRefusedText, textOfWrite } from "./drafts.ts";
import { tellApplied } from "./elsewhere.ts";
import { noteLeft, noteWaiting } from "./hooks.ts";

/** `elsewhere`: another window of the device sends this person's writes, so this one did not. `unreadable`: the store did not answer this window, which let go of the lock. */
export type FlushStop =
  | "idle"
  | "unreachable"
  | "unreadable"
  | "signed-out"
  | "unsupported"
  | "elsewhere";

export interface FlushHooks {
  /** A row was applied by the server. Said before the device lets go of the row, so a screen never has it in neither place. */
  readonly applied: (row: OutboxRow) => void;
  /** A row was refused and moved to the rejected table. */
  readonly rejected: (row: OutboxRow, error: ApiError) => void;
  readonly stopped: (reason: FlushStop) => void;
}

/**
 * The rows this window is sending now, by `seq`: a row that is on its way is not taken back by a newer write of the same
 * text (`enqueue`, `compact`). Another window that sends holds the lock, and a row it is sending may be taken: the server
 * applies each key once and the newer write goes after it, so the field ends as the last text either way.
 */
const sending = new Set<number>();

/**
 * The text of a day's line or diary is one record of the person's, however many times it was put on the device while
 * they typed: of the writes of the same field that have not gone, only the last is kept. A write that is being sent is not
 * touched. `own` is a transaction over the outbox; the rows taken are returned for the screens to stop drawing them.
 */
const takeOlderOf = async (
  store: NabomDb,
  owner: string,
  row: Pick<OutboxRow, "operation" | "input">,
): Promise<ReadonlyArray<OutboxRow>> => {
  const field = textOfWrite(row)?.key;
  if (field === undefined) return [];
  const older = await store.outbox
    .where("owner")
    .equals(owner)
    .filter(
      (other) =>
        other.seq !== undefined && !sending.has(other.seq) && textOfWrite(other)?.key === field,
    )
    .toArray();
  await store.outbox.bulkDelete(older.map((other) => other.seq as number));
  return older;
};

/**
 * Puts the writes that were put on the device one by one while a text was typed (an app of before the coalescing, a store
 * that kept them while it was offline) together: for each field the last of the writes that have not gone stays. Run when
 * the app opens, so what the person left with 38 rows is one row when they come back.
 */
export const compact = async (owner: string): Promise<void> => {
  const store = deviceStore(owner);
  const taken: OutboxRow[] = [];
  await store.transaction("rw", store.outbox, async () => {
    const rows = await store.outbox.where("owner").equals(owner).sortBy("seq");
    const last = new Map<string, number>();
    for (const row of rows) {
      const field = textOfWrite(row)?.key;
      if (field !== undefined && row.seq !== undefined) last.set(field, row.seq);
    }
    const older = rows.filter((row) => {
      const field = textOfWrite(row)?.key;
      return (
        field !== undefined &&
        row.seq !== undefined &&
        !sending.has(row.seq) &&
        last.get(field) !== row.seq
      );
    });
    await store.outbox.bulkDelete(older.map((row) => row.seq as number));
    taken.push(...older);
  });
  for (const row of taken) noteLeft(row);
};

/**
 * `key` is given when the write was already sent once with it (straight to the server): a retry carries the same key.
 *
 * `within` is the longest (ms) the store may take to keep the row: the store of a device can fail to answer (a window of
 * the app that holds its database, a browser slow to wake its storage), and a write that waits on it with no end is a
 * button that stays pressed and says nothing. Past it the write is given up (`StoreSilent`): the transaction is aborted
 * where it already waits for its turn, and a transaction the store has not yet begun aborts itself as it begins, so a
 * store that answers later keeps no row of a write that was told to the person as not kept. A row the store is already
 * committing is kept, and is what is returned. Without `within` it waits for as long as the store takes.
 */
export const enqueue = async <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  key: string = uuidv7(),
  within?: number,
): Promise<OutboxRow> => {
  const row: OutboxRow = { key, owner, operation, input, createdAt: Date.now() };
  const store = deviceStore(owner);
  let transaction: Transaction | undefined;
  let givenUp = false;
  let taken: ReadonlyArray<OutboxRow> = [];
  const { promise: silent, reject } = Promise.withResolvers<never>();
  const keeping = store.transaction("rw", store.outbox, async (own) => {
    transaction = own;
    if (givenUp) {
      own.abort();
      return undefined;
    }
    taken = await takeOlderOf(store, owner, row);
    return store.outbox.add(row);
  });
  const timer =
    within === undefined
      ? undefined
      : setTimeout(() => {
          givenUp = true;
          try {
            transaction?.abort();
          } catch {
            // the store is already committing the row: it is kept, and `keeping` says so
            givenUp = false;
            return;
          }
          reject(new StoreSilent(owner));
        }, within);
  let seq: number | undefined;
  try {
    seq = await Promise.race([keeping, silent]);
  } catch (error) {
    throw givenUp ? new StoreSilent(owner) : error;
  } finally {
    clearTimeout(timer);
  }
  const kept = seq === undefined ? row : { ...row, seq };
  for (const older of taken) noteLeft(older);
  noteWaiting(kept);
  return kept;
};

/** The photo an attach row names; any other row names none. */
const photoIdOf = (row: OutboxRow): string | undefined => {
  const input = row.input;
  return row.operation === "photos.attach" &&
    typeof input === "object" &&
    input !== null &&
    "id" in input &&
    typeof input.id === "string"
    ? input.id
    : undefined;
};

/** The photo an attach row names, when its files are still on the device and are this person's. */
const waitingPhoto = async (store: NabomDb, row: OutboxRow): Promise<PhotoRow | undefined> => {
  const id = photoIdOf(row);
  const photo = id === undefined ? undefined : await store.photos.get(id);
  return photo?.owner === row.owner ? photo : undefined;
};

const operationOf = (name: string) =>
  Object.hasOwn(WRITE_OPERATIONS, name) ? WRITE_OPERATIONS[name as WriteName] : undefined;

/**
 * Puts a refused write in the `rejected` table; call it inside a transaction of `store` over `outbox`, `rejected`,
 * `photos` and `drafts`. The one rule for every refusal, whether the write came from the outbox or was sent straight to
 * the server.
 */
const refuse = async (store: NabomDb, row: OutboxRow, error: ApiError): Promise<void> => {
  // a photo the server refused has no use for its files, and the person picks it again
  const refusedId = photoIdOf(row);
  if (refusedId !== undefined) await store.photos.delete(refusedId);
  await store.rejected.add({
    owner: row.owner,
    operation: row.operation,
    input: row.input,
    code: error.code,
    ...(error.reason === undefined ? {} : { reason: error.reason }),
    ...(error.field === undefined ? {} : { field: error.field }),
    message: error.message,
    createdAt: Date.now(),
  });
  // a refused line or diary is still what the person wrote: it stays on the device as their draft
  await keepRefusedText(store, row);
};

/**
 * A write that was sent straight to the server (not through the outbox) and refused for good: it is kept as the same
 * refused record a refusal of the outbox leaves.
 */
const refuseSent = <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  error: ApiError,
): Promise<void> => {
  const store = deviceStore(owner);
  return store.transaction("rw", store.outbox, store.rejected, store.photos, store.drafts, () =>
    refuse(store, { key: "", owner, operation, input, createdAt: Date.now() }, error),
  );
};

/** How a write sent straight to the server ended: the server took it, refused it for good (kept as a refused record), or it has to wait. */
export type Sent =
  | { readonly status: "taken" }
  | { readonly status: "refused"; readonly error: ApiError }
  /** `unreachable`: the server could not be reached at all (as opposed to one that answered it cannot take it now). */
  | { readonly status: "waits"; readonly unreachable: boolean };

/**
 * Sends a write to the server now, with `key`, and says how it ended; the answer of the server is waited for. The
 * rules are the outbox's own: no connection, a server that cannot answer now, a sign-out or an app out of date are a
 * write that waits (the caller puts it on the device with the same key, so a second try is the same write); any other
 * refusal is kept as a refused record.
 */
export const sendDirect = async <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  key: string,
): Promise<Sent> => {
  try {
    await send(WRITE_OPERATIONS[operation] as never, input as never, key);
    return { status: "taken" };
  } catch (error) {
    if (!(error instanceof ApiError)) return { status: "waits", unreachable: true };
    if (endsSession(error.code) || error.code === UNSUPPORTED_CODE || error.retryable)
      return { status: "waits", unreachable: false };
    await refuseSent(owner, operation, input, error);
    return { status: "refused", error };
  }
};

/** The flush of each person that is running: one at a time for a person, a second call while it runs waits for it. */
const flushing = new Map<string, Promise<FlushStop>>();

/**
 * The longest a flush waits for the device's store to answer one thing it asks of it. A store that does not answer (a
 * window of the app that holds its database and cannot let go) leaves the window that sends holding the lock for ever, and
 * with it every other window: past this the flush ends as `unreadable` and lets go of the lock, and is tried again.
 */
const STORE_READ_MS = 5000;

const answered = async <Answer>(owner: string, asked: Promise<Answer>): Promise<Answer> => {
  const { promise: silent, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new StoreSilent(owner)), STORE_READ_MS);
  try {
    return await Promise.race([asked, silent]);
  } finally {
    clearTimeout(timer);
  }
};

const drain = async (owner: string, hooks: FlushHooks): Promise<FlushStop> => {
  for (;;) {
    const store = deviceStore(owner);
    const row = await answered(owner, store.outbox.where("owner").equals(owner).first());
    if (row === undefined) return "idle";
    const operation = operationOf(row.operation);
    const seq = row.seq;
    if (seq !== undefined) sending.add(seq);
    try {
      const photo = await answered(owner, waitingPhoto(store, row));
      if (photo !== undefined) {
        try {
          await upload(PHOTO_UPLOAD_PATH, await photoForm(photo.id, photo), (fraction) =>
            noteProgress(photo.id, fraction),
          );
        } catch (error) {
          // told to PostHog, then handled below as any failure of this row is
          reportPhotoFailure(error);
          throw error;
        } finally {
          clearProgress(photo.id);
        }
        // uploaded: the server has them; a retry of the attach below does not send them again
        await answered(owner, store.photos.delete(photo.id));
      }
      if (operation !== undefined) await send(operation as never, row.input as never, row.key);
      tellApplied(row);
      hooks.applied(row);
      await answered(owner, store.outbox.delete(row.seq as number));
      noteLeft(row);
    } catch (error) {
      if (error instanceof NetworkError) return "unreachable";
      if (error instanceof ApiError) {
        if (endsSession(error.code)) return "signed-out";
        if (error.code === UNSUPPORTED_CODE) return "unsupported";
        if (error.retryable) return "unreachable";
        // another window may have sent or refused this row meanwhile (a lock taken from this one, a browser without locks): it is refused once, by whoever finds it still here
        const refused = await answered(
          owner,
          store.transaction(
            "rw",
            store.outbox,
            store.rejected,
            store.photos,
            store.drafts,
            async () => {
              if ((await store.outbox.get(row.seq as number)) === undefined) return false;
              await refuse(store, row, error);
              await store.outbox.delete(row.seq as number);
              return true;
            },
          ),
        );
        noteLeft(row);
        if (refused) hooks.rejected(row, error);
        continue;
      }
      throw error;
    } finally {
      if (seq !== undefined) sending.delete(seq);
    }
  }
};

const run = async (owner: string, hooks: FlushHooks): Promise<FlushStop> => {
  try {
    return await drain(owner, hooks);
  } catch (error) {
    // the store was let go while the line was running (a sign-out, the server's 403): nothing is left to send. A store
    // that is still open and does not answer is `unreadable`: the lock is let go and the line is tried again. One that
    // is open and fails otherwise is the device failing, and is the caller's to hear
    if (openStoreOf(owner) === undefined) return "signed-out";
    if (error instanceof StoreSilent) return "unreadable";
    throw error;
  }
};

/** The name of the lock a window takes to send a person's writes: one window of the device at a time. */
const lockOf = (owner: string): string => `nabom-send:${owner}`;

/**
 * Runs `send` as the one window of this device that sends `owner`'s writes. The writes are the person's, not a window's:
 * several windows of the app (the installed app beside two browser tabs) would otherwise each send them, and each
 * refuse them. A window that finds another sending does not (`elsewhere`) and asks again later. The window that sends
 * can be one that never finishes (a tab the browser froze): `steal` takes the lock from it, which is safe because every
 * try of a write carries the same key and the server applies it once. A window that had the lock taken from it ends as
 * `elsewhere` too: the other sends now. A browser without the Web Locks API has every window send, as before.
 */
const alone = async (
  owner: string,
  steal: boolean,
  send: () => Promise<FlushStop>,
): Promise<FlushStop> => {
  if (typeof navigator === "undefined" || !("locks" in navigator)) return send();
  try {
    return await navigator.locks.request(
      lockOf(owner),
      steal ? { steal: true } : { ifAvailable: true },
      (lock): FlushStop | Promise<FlushStop> => (lock === null ? "elsewhere" : send()),
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "elsewhere";
    throw error;
  }
};

/** `steal`: the window that sends has not finished for too long, and this one sends in its place. */
export const flush = (
  owner: string,
  hooks: FlushHooks,
  options: { readonly steal?: boolean } = {},
): Promise<FlushStop> => {
  const running = flushing.get(owner);
  if (running !== undefined) return running;
  const started = alone(owner, options.steal === true, () => run(owner, hooks))
    .then((reason) => {
      hooks.stopped(reason);
      return reason;
    })
    .finally(() => {
      flushing.delete(owner);
    });
  flushing.set(owner, started);
  return started;
};

export const pendingRows = (owner: string): Promise<OutboxRow[]> =>
  deviceStore(owner).outbox.where("owner").equals(owner).toArray();
