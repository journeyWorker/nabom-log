/**
 * The write queue. `enqueue` returns after the row is on the device; `flush` sends one person's rows in order.
 * The file transfers for consecutive photo rows can overlap. Their attach commands still run in order, with the
 * same account checks and idempotency keys as other writes. Files stay until the attach is applied or discarded.
 * A photo that cannot go now is passed over, and only what is behind it of the same photo waits for it.
 */
import { ApiError, endsSession, NetworkError, UNSUPPORTED_CODE } from "../api/errors.ts";
import { heardHead } from "../api/journal-head.ts";
import { send } from "../api/call.ts";
import {
  anyAskedAgain,
  clearProgress,
  forgetAsked,
  forgetUploadFailed,
  passOver,
  wasTried,
} from "./photo-progress.ts";
import { WRITE_OPERATIONS, type WriteInput, type WriteName } from "../api/operations.ts";
import { uuidv7 } from "../lib/ids.ts";
import { telemetry } from "../telemetry/index.ts";
import {
  deviceStore,
  openStoreOf,
  StoreSilent,
  type NabomDb,
  type OutboxRow,
  type PhotoRow,
  type PhotoIntakeRow,
  type RejectedRow,
} from "./db.ts";
import { keepRefusedText, textOfWrite } from "./drafts.ts";
import { tellApplied } from "./elsewhere.ts";
import { noteLeft, notePicked, noteRefused, noteWaiting } from "./hooks.ts";
import { keepWithin } from "./keep-within.ts";
import { nextOnLine } from "./next-on-line.ts";
import { failedOnWay, wentUp } from "./photo-batches.ts";
import { readyLine } from "./photo-erase.ts";
import { lineIdOf, photoIdOf, placeOfAttach } from "./photo-line.ts";
import { notePhotoStopped, transferPhoto } from "./photo-transfer.ts";
import { photoBytes, type PhotoFiles } from "./photos.ts";
import type { AppliedWrite } from "./settling.ts";

/** `elsewhere`: another window of the device sends this person's writes, so this one did not. `unreadable`: the store did not answer this window, which let go of the lock. */
export type FlushStop =
  | "idle"
  | "unreachable"
  | "unreadable"
  | "signed-out"
  | "unsupported"
  | "elsewhere";

/** Why a row was set apart: what the server answered (`ApiError`), or what this device could not do (`DEVICE_UNREADABLE`). */
export interface Refusal {
  readonly code: string;
  readonly message: string;
  readonly reason?: string | undefined;
  readonly field?: string | undefined;
}

/** The code of a row that this device cannot send (a file it cannot read, a value it cannot write): the server never saw it. */
export const UNREADABLE_CODE = "DEVICE_UNREADABLE";

/** What went wrong on this device while a row was being made ready to send, as opposed to what the network or the server said. */
class LocalFailure extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "unreadable", { cause });
    this.name = "LocalFailure";
  }
}

export interface FlushHooks {
  /** A row was applied by the server. Said before the device lets go of the row, so a screen never has it in neither place. */
  readonly applied: (row: AppliedWrite) => void;
  /** A row was refused and moved to the rejected table. */
  readonly rejected: (row: OutboxRow, refusal: Refusal) => void;
  readonly stopped: (reason: FlushStop) => void;
  /** Asked before anything is sent: false ends the flush (`signed-out`), this window may not send these writes any more. */
  readonly maySend?: () => boolean;
}

/**
 * The rows this window is sending now, by `seq`: a row that is on its way is not taken back by a newer write of the same
 * text (`enqueue`, `compact`). Another window that sends holds the lock, and a row it is sending may be taken: the server
 * applies each key once and the newer write goes after it, so the field ends as the last text either way.
 */
const sending = new Set<number>();

/**
 * The text of a day's line, diary or memo is one record of the person's, however many times it was put on the device while
 * they typed: of the writes of the same field that have not gone, only the last is kept. A write that is being sent is not
 * touched; `keep` is the row that stays (the last, when the rows are already there). Call it inside a transaction over the
 * outbox; the rows taken are returned for the screens to stop drawing them.
 */
const takeSuperseded = async (
  store: NabomDb,
  owner: string,
  field: string,
  keep?: number,
): Promise<ReadonlyArray<OutboxRow>> => {
  const older = await store.outbox
    .where("owner")
    .equals(owner)
    .filter(
      (other) =>
        other.seq !== undefined &&
        other.seq !== keep &&
        !sending.has(other.seq) &&
        textOfWrite(other)?.key === field,
    )
    .toArray();
  await store.outbox.bulkDelete(older.map((other) => other.seq as number));
  return older;
};

/**
 * Puts the writes that were put on the device one by one while a text was typed (an app of before the coalescing, a store
 * that kept them while it was offline) together, by the same rule `enqueue` keeps: for each field the last of the writes
 * that have not gone stays. Run when the app opens, so what the person left with 38 rows is one row when they come back.
 */
export const compact = async (owner: string): Promise<void> => {
  const store = deviceStore(owner);
  const taken: OutboxRow[] = [];
  await store.transaction("rw", store.outbox, async () => {
    const last = new Map<string, number>();
    for (const row of await store.outbox.where("owner").equals(owner).sortBy("seq")) {
      const field = textOfWrite(row)?.key;
      if (field !== undefined && row.seq !== undefined) last.set(field, row.seq);
    }
    for (const [field, keep] of last)
      taken.push(...(await takeSuperseded(store, owner, field, keep)));
  });
  for (const row of taken) noteLeft(row);
};

/** `key` is given when the write was already sent once: a retry carries the same key. */
export const enqueue = async <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  key?: string,
  within?: number,
): Promise<OutboxRow> => {
  const row: OutboxRow = {
    key: key ?? uuidv7(),
    owner,
    operation,
    input,
    createdAt: Date.now(),
    ...(operation === "photos.attach" && key === undefined ? { unsent: true } : {}),
  };
  const store = deviceStore(owner);
  let taken: ReadonlyArray<OutboxRow> = [];
  const seq = await keepWithin(
    owner,
    within,
    (keep) => store.transaction("rw", store.outbox, keep),
    async () => {
      const field = textOfWrite(row)?.key;
      if (field !== undefined) taken = await takeSuperseded(store, owner, field);
      return store.outbox.add(row);
    },
  );
  const kept = { ...row, seq: seq as number };
  for (const older of taken) noteLeft(older);
  noteWaiting(kept);
  return kept;
};

/**
 * Replace a saved original with its two JPEGs and the attach command, and let go of its place, in one transaction. The
 * command takes the order of the place (`heldOrder`: of a place the store would not keep). Gives the command's input, or
 * nothing when the original was done with meanwhile.
 */
export const enqueueReducedPhoto = async (
  store: NabomDb,
  owner: string,
  original: PhotoIntakeRow,
  files: PhotoFiles,
  within: number,
  heldOrder?: number,
): Promise<(PhotoIntakeRow["input"] & { readonly order?: number }) | undefined> => {
  const { id } = original;
  const createdAt = Date.now();
  const photo = { id, owner, createdAt, ...(await photoBytes(files)) };
  const key = uuidv7();
  if (openStoreOf(owner) !== store) return undefined;
  const kept = await keepWithin(
    owner,
    within,
    (keep) =>
      store.transaction(
        "rw",
        [store.outbox, store.photos, store.photoIntake, store.photoSlots],
        keep,
      ),
    async () => {
      if ((await store.photoIntake.where("id").equals(id).count()) === 0) return undefined;
      const order = (await store.photoSlots.get(id))?.order ?? heldOrder;
      const input = order === undefined ? original.input : { ...original.input, order };
      const row: OutboxRow = {
        key,
        owner,
        operation: "photos.attach",
        input,
        createdAt,
        unsent: true,
      };
      await store.photoIntake.delete(id);
      await store.photoSlots.delete(id);
      await store.photos.add(photo);
      return { input, row, seq: await store.outbox.add(row) };
    },
  );
  if (kept?.seq === undefined) return undefined;
  notePicked(photo);
  noteWaiting({ ...kept.row, seq: kept.seq });
  return kept.input;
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
 * Puts a refused write in the `rejected` table; call it inside a transaction of `store` over `outbox`, `rejected`
 * and `drafts`. The one rule for every refusal, whether the write came from the outbox or was sent straight to
 * the server.
 */
const refuse = async (store: NabomDb, row: OutboxRow, error: Refusal): Promise<RejectedRow> => {
  // the files of a refused photo stay: the refused record can be sent again with them, and goes with them when it is cleared
  const refused: RejectedRow = {
    owner: row.owner,
    operation: row.operation,
    input: row.input,
    code: error.code,
    ...(error.reason === undefined ? {} : { reason: error.reason }),
    ...(error.field === undefined ? {} : { field: error.field }),
    message: error.message,
    createdAt: Date.now(),
  };
  const id = (await store.rejected.add(refused)) as number;
  // a refused line or diary is still what the person wrote: it stays on the device as their draft
  await keepRefusedText(store, row);
  return { ...refused, id };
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
): Promise<RejectedRow> => {
  const store = deviceStore(owner);
  return store.transaction("rw", store.outbox, store.rejected, store.drafts, () =>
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

/** The row waits no more (it was applied, or set apart): a photo it held has no failure left to tell of. */
const left = (row: OutboxRow): void => {
  const photo = photoIdOf(row);
  if (photo !== undefined) forgetUploadFailed(photo);
  noteLeft(row);
};

/**
 * Sets a row apart as refused, once: another window may have sent or refused it meanwhile (a lock taken from this one, a
 * browser without locks), so it is refused by whoever finds it still here. True when this call moved it.
 */
const setApart = async (store: NabomDb, row: OutboxRow, refusal: Refusal): Promise<boolean> => {
  const refused = await answered(
    row.owner,
    store.transaction("rw", store.outbox, store.rejected, store.drafts, async () => {
      if ((await store.outbox.get(row.seq as number)) === undefined) return undefined;
      const moved = await refuse(store, row, refusal);
      await store.outbox.delete(row.seq as number);
      return moved;
    }),
  );
  // in one moment: a refused photo stands where it stood, and is not gone from its day in between
  if (refused !== undefined) noteRefused(refused);
  const photo = photoIdOf(row);
  if (photo !== undefined) failedOnWay(photo);
  left(row);
  return refused !== undefined;
};

/** The code of a detach of a photo the server does not have. */
const NO_PHOTO_CODE = "PHOTO_NOT_FOUND";

/**
 * The last thing before a photo's row is sent: from here on the server may have it, so its attach is no longer marked as
 * never sent. False when the row was taken off the line meanwhile (its files were going up as the person erased it): it
 * is not sent then.
 */
const beginSending = (store: NabomDb, row: OutboxRow): Promise<boolean> =>
  answered(
    row.owner,
    store.transaction("rw", store.outbox, async () => {
      const held = await store.outbox.get(row.seq as number);
      if (held === undefined) return false;
      const { unsent, ...sent } = held;
      if (unsent === true) await store.outbox.put(sent);
      return true;
    }),
  );

/**
 * Bounded to keep multipart bodies and decoded previews from building up on a phone. As many photos in a row that cannot
 * be taken end the try: it is the server or the connection then, and the files of the others are not sent for nothing.
 */
const PHOTO_TRANSFERS = 3;

/**
 * The line stops at a write that cannot be taken now: the photos behind it that were tried before are not going up either,
 * and their tiles say so. One that was never tried only waits its turn: it did not fail.
 */
const stopAt = async (
  store: NabomDb,
  owner: string,
  error: ApiError | NetworkError,
): Promise<"unreachable"> => {
  const rows = await answered(owner, store.outbox.where("owner").equals(owner).toArray());
  for (const row of rows) {
    const photo = photoIdOf(row);
    if (photo !== undefined && wasTried(photo)) notePhotoStopped(photo, error);
  }
  return "unreachable";
};

const sendLine = async (owner: string, hooks: FlushHooks): Promise<FlushStop> => {
  /* the last row the line has come to */
  let after: number | undefined;
  /* what is left of the photos up to the next other write, or that write */
  let run: ReadonlyArray<OutboxRow> = [];
  /* the last photo that could not be taken now: the line goes on with the photos behind it, and stops at another write */
  let photoError: ApiError | NetworkError | undefined;
  let failedInARow = 0;
  /* the photos of the rows that could not: what is behind them of the same photo (its detach) waits */
  const stuck = new Set<string>();
  await answered(owner, readyLine(deviceStore(owner), owner));
  for (;;) {
    const store = deviceStore(owner);
    if (run.length === 0) {
      run = await answered(owner, nextOnLine(store, owner, after));
      if (run.length === 0) return photoError === undefined ? "idle" : "unreachable";
      after = Math.max(...run.map((row) => row.seq as number));
    }
    // asked for again: the person may have taken one off since the run was read
    const next = run.slice(0, PHOTO_TRANSFERS).map((row) => row.seq as number);
    run = run.slice(PHOTO_TRANSFERS);
    const found = await answered(owner, store.outbox.bulkGet(next));
    const batch = found.filter((row) => row !== undefined);
    const [first] = batch;
    if (first === undefined) continue;
    if (photoError !== undefined && lineIdOf(first) === undefined)
      return stopAt(store, owner, photoError);

    let photos: ReadonlyArray<PhotoRow | undefined> = [];
    for (const row of batch) sending.add(row.seq as number);
    try {
      photos = await answered(owner, Promise.all(batch.map((row) => waitingPhoto(store, row))));
      if (openStoreOf(owner) === undefined || hooks.maySend?.() === false) return "signed-out";
      const transfers = await Promise.allSettled(
        photos.map((photo) => (photo === undefined ? Promise.resolve() : transferPhoto(photo))),
      );
      for (const [index, row] of batch.entries()) {
        if (openStoreOf(owner) === undefined || hooks.maySend?.() === false) return "signed-out";
        const operation = operationOf(row.operation);
        if (operation === undefined) return "unsupported";
        const seq = row.seq as number;
        const photo = photos[index];
        const transfer = transfers[index];
        const line = lineIdOf(row);
        if (line !== undefined && stuck.has(line)) continue;
        try {
          if (
            line !== undefined &&
            transfer?.status !== "rejected" &&
            !(await beginSending(store, row))
          ) {
            left(row);
            continue;
          }
          try {
            if (transfer?.status === "rejected") throw transfer.reason;
            await send(operation as never, row.input as never, row.key);
          } catch (error) {
            if (error instanceof ApiError || error instanceof NetworkError) throw error;
            throw new LocalFailure(error);
          }
          failedInARow = 0;
          const applied: AppliedWrite = { ...row, head: heardHead() };
          tellApplied(applied);
          hooks.applied(applied);
          const stood = await answered(
            owner,
            store.transaction("rw", store.outbox, store.photos, async () => {
              // taken off by the person as it was sent: its files may be left for `되돌리기`, and its detach is on the line
              if ((await store.outbox.get(seq)) === undefined) return false;
              await store.outbox.delete(seq);
              if (photo !== undefined) await store.photos.delete(photo.id);
              return true;
            }),
          );
          const place = stood && photo !== undefined ? placeOfAttach(row) : undefined;
          if (place !== undefined) wentUp(place.day, place.id, place.order);
          left(row);
        } catch (error) {
          if (error instanceof ApiError) {
            if (endsSession(error.code)) return "signed-out";
            if (error.code === UNSUPPORTED_CODE) return "unsupported";
            if (!error.retryable) {
              failedInARow = 0;
              if (row.ignoreMissing === true) {
                // nothing the person did is refused: the server never had the photo, or keeps it, and then it is read again
                await answered(owner, store.outbox.delete(seq));
                left(row);
                if (error.code !== NO_PHOTO_CODE) hooks.rejected(row, error);
                continue;
              }
              if (await setApart(store, row, error)) hooks.rejected(row, error);
              continue;
            }
          }
          if (error instanceof NetworkError || error instanceof ApiError) {
            if (line === undefined) return stopAt(store, owner, error);
            if (photo !== undefined) notePhotoStopped(photo.id, error);
            stuck.add(line);
            passOver(line);
            failedInARow += 1;
            photoError = error;
            continue;
          }
          if (!(error instanceof LocalFailure)) throw error;
          telemetry.exception(error.cause ?? error, { failure: "outbox-row" });
          const refusal = { code: UNREADABLE_CODE, message: error.message };
          if (await setApart(store, row, refusal)) hooks.rejected(row, refusal);
        }
      }
      if (photoError !== undefined && failedInARow >= PHOTO_TRANSFERS)
        return stopAt(store, owner, photoError);
    } finally {
      for (const row of batch) sending.delete(row.seq as number);
      for (const photo of photos) if (photo !== undefined) clearProgress(photo.id);
    }
  }
};

/**
 * Sends the line, and once more when the person asked for a photo again while a try that stopped was running: it had
 * decided that photo before the press.
 */
const drain = async (owner: string, hooks: FlushHooks): Promise<FlushStop> => {
  let stop: FlushStop;
  do {
    forgetAsked();
    stop = await sendLine(owner, hooks);
  } while (stop === "unreachable" && anyAskedAgain());
  return stop;
};

/** What the device failed at, told to PostHog once for each kind in a visit (a flush that is tried again does not tell it again). */
const told = new Set<string>();
const tell = (error: unknown): void => {
  const kind = error instanceof Error ? `${error.name}:${error.message}` : "unknown";
  if (told.has(kind)) return;
  told.add(kind);
  telemetry.exception(error, { failure: "outbox" });
};

const run = async (owner: string, hooks: FlushHooks): Promise<FlushStop> => {
  try {
    return await drain(owner, hooks);
  } catch (error) {
    // the store was let go while the line was running (a sign-out, the server's 403): nothing is left to send. A store
    // that is still open and does not answer is `unreadable`: the lock is let go and the line is tried again. One that
    // is open and fails otherwise (a full device, a store that cannot be read) is the same stop and is told to PostHog:
    // a flush that ended by throwing would be an unheard rejection, with no retry, and every write behind it left waiting
    if (openStoreOf(owner) === undefined) return "signed-out";
    if (!(error instanceof StoreSilent)) tell(error);
    return "unreadable";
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
  // failure-policy: the lock itself failed (a browser that has the API and will not give it): the same stop as a store that fails, told to PostHog once and tried again
  const started = alone(owner, options.steal === true, () => run(owner, hooks))
    .catch((error: unknown): FlushStop => {
      tell(error);
      return "unreadable";
    })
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
