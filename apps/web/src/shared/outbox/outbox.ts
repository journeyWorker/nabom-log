/**
 * The write queue. `enqueue` returns after the row is on the device; `flush` sends one person's rows in order.
 * The file transfers for consecutive photo rows can overlap. Their attach commands still run in order, with the
 * same account checks and idempotency keys as other writes. Files stay until the attach is applied or discarded.
 * A photo that cannot go now is passed over, and only what is behind it of the same photo waits for it.
 */
import { Data, Duration, Effect } from "effect";
import { ApiError, endsSession, NetworkError, UNSUPPORTED_CODE } from "../api/errors.ts";
import { heardHead } from "../api/journal-head.ts";
import { send } from "../api/call.ts";
import { type BrowserOperationError, nowMillis, runBrowser, tryPromise } from "../runtime/index.ts";
import {
  anyAskedAgain,
  clearProgress,
  forgetAsked,
  forgetUploadFailed,
  passOver,
  wasTried,
} from "./photo-progress.ts";
import {
  operationOf,
  WRITE_OPERATIONS,
  type WriteInput,
  type WriteName,
} from "../api/operations.ts";
import { uuidv7 } from "../lib/ids.ts";
import { reportHandled, telemetry } from "../telemetry/index.ts";
import {
  deviceStore,
  openStoreOf,
  StoreSilent,
  type NabomDb,
  type OutboxRow,
  type PhotoRow,
  type PhotoIntakeRow,
  type RejectedRow,
  type StoredOutboxRow,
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
import { alone } from "./send-lock.ts";
import type { AppliedWrite } from "./settling.ts";

/** `elsewhere`: another window sends this person's writes. `unreadable`: the store did not answer this window. */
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
class LocalFailure extends Data.TaggedError("LocalFailure")<{
  readonly message: string;
  readonly cause: unknown;
}> {
  constructor(cause: unknown) {
    super({ message: cause instanceof Error ? cause.message : "unreadable", cause });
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

/** Rows this window is sending now, by `seq`, so a newer write of the same text does not supersede them. */
const sending = new Set<number>();

const runUnwrapped = <A>(effect: Effect.Effect<A, BrowserOperationError>): Promise<A> =>
  runBrowser(effect.pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))));

const tryStep = <A>(thunk: () => Promise<A>): Effect.Effect<BrowserOperationError | undefined> =>
  tryPromise(thunk).pipe(
    Effect.as<BrowserOperationError | undefined>(undefined),
    Effect.catchTag("BrowserOperationError", (err) => Effect.succeed(err)),
  );

const takeSuperseded = (
  store: NabomDb,
  owner: string,
  field: string,
  keep?: number,
): Promise<ReadonlyArray<OutboxRow>> =>
  store.outbox
    .where("owner")
    .equals(owner)
    .filter(
      (other) => other.seq !== keep && !sending.has(other.seq) && textOfWrite(other)?.key === field,
    )
    .toArray()
    .then((older) => store.outbox.bulkDelete(older.map((other) => other.seq)).then(() => older));

/** Coalesces older waiting text writes per field to the latest one on open. */
export const compact = (owner: string): Promise<void> =>
  runUnwrapped(
    tryPromise(() => {
      const store = deviceStore(owner);
      const taken: OutboxRow[] = [];
      return store
        .transaction("rw", store.outbox, () =>
          store.outbox
            .where("owner")
            .equals(owner)
            .sortBy("seq")
            .then((rows) => {
              const last = new Map<string, number>();
              for (const row of rows) {
                const field = textOfWrite(row)?.key;
                if (field !== undefined) last.set(field, row.seq);
              }
              return [...last].reduce<Promise<void>>(
                (chain, [field, keep]) =>
                  chain.then(() =>
                    takeSuperseded(store, owner, field, keep).then((older) => {
                      taken.push(...older);
                    }),
                  ),
                Promise.resolve(),
              );
            }),
        )
        .then(() => {
          for (const row of taken) noteLeft(row);
        });
    }),
  );

/** `key` is given when the write was already sent once: a retry carries the same key. */
export const enqueue = <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  key?: string,
  within?: number,
): Promise<OutboxRow> =>
  runUnwrapped(
    tryPromise(() => {
      const row: OutboxRow = {
        key: key ?? uuidv7(),
        owner,
        operation,
        input,
        createdAt: nowMillis(),
        ...(operation === "photos.attach" && key === undefined ? { unsent: true } : {}),
      };
      const store = deviceStore(owner);
      let taken: ReadonlyArray<OutboxRow> = [];
      return keepWithin(
        owner,
        within,
        (keep) => store.transaction("rw", store.outbox, keep),
        () => {
          const field = textOfWrite(row)?.key;
          return (
            field === undefined
              ? Promise.resolve()
              : takeSuperseded(store, owner, field).then((older) => {
                  taken = older;
                })
          ).then(() => store.outbox.add(row));
        },
      ).then((seq) => {
        const kept = { ...row, seq };
        for (const older of taken) noteLeft(older);
        noteWaiting(kept);
        return kept;
      });
    }),
  );

/** Replace a saved original with its two JPEGs and attach command, releasing its slot, in one transaction. */
export const enqueueReducedPhoto = (
  store: NabomDb,
  owner: string,
  original: PhotoIntakeRow,
  files: PhotoFiles,
  within: number,
  heldOrder?: number,
): Promise<(PhotoIntakeRow["input"] & { readonly order?: number }) | undefined> =>
  runUnwrapped(
    tryPromise(() => {
      const { id } = original;
      const createdAt = nowMillis();
      const key = uuidv7();
      return photoBytes(files).then((bytes) => {
        const photo = { id, owner, createdAt, ...bytes };
        if (openStoreOf(owner) !== store) return undefined;
        return keepWithin(
          owner,
          within,
          (keep) =>
            store.transaction(
              "rw",
              [store.outbox, store.photos, store.photoIntake, store.photoSlots],
              keep,
            ),
          () =>
            store.photoIntake
              .where("id")
              .equals(id)
              .count()
              .then((count) =>
                count === 0
                  ? undefined
                  : store.photoSlots.get(id).then((slot) => {
                      const order = slot?.order ?? heldOrder;
                      const input =
                        order === undefined ? original.input : { ...original.input, order };
                      const row: OutboxRow = {
                        key,
                        owner,
                        operation: "photos.attach",
                        input,
                        createdAt,
                        unsent: true,
                      };
                      return Promise.all([
                        store.photoIntake.delete(id),
                        store.photoSlots.delete(id),
                        store.photos.add(photo),
                      ])
                        .then(() => store.outbox.add(row))
                        .then((seq) => ({ input, row, seq }));
                    }),
              ),
        ).then((kept) => {
          if (kept?.seq === undefined) return undefined;
          notePicked(photo);
          noteWaiting({ ...kept.row, seq: kept.seq });
          return kept.input;
        });
      });
    }),
  );

const waitingPhoto = (store: NabomDb, row: OutboxRow): Promise<PhotoRow | undefined> => {
  const id = photoIdOf(row);
  return id === undefined
    ? Promise.resolve(undefined)
    : store.photos.get(id).then((photo) => (photo?.owner === row.owner ? photo : undefined));
};

const keptInput = ({ input }: OutboxRow): object => {
  if (typeof input !== "object" || input === null)
    throw new TypeError("the row holds no input to send");
  return input;
};

/** Puts a refused write in `rejected` inside a transaction over `outbox`, `rejected`, and `drafts`. */
const refuse = (store: NabomDb, row: OutboxRow, error: Refusal): Promise<RejectedRow> => {
  const refused: RejectedRow = {
    owner: row.owner,
    operation: row.operation,
    input: row.input,
    code: error.code,
    ...(error.reason === undefined ? {} : { reason: error.reason }),
    ...(error.field === undefined ? {} : { field: error.field }),
    message: error.message,
    createdAt: nowMillis(),
  };
  return store.rejected
    .add(refused)
    .then((id) => keepRefusedText(store, row).then(() => ({ ...refused, id })));
};

const refuseSent = <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  error: ApiError,
): Promise<RejectedRow> => {
  const store = deviceStore(owner);
  return store.transaction("rw", store.outbox, store.rejected, store.drafts, () =>
    refuse(store, { key: "", owner, operation, input, createdAt: nowMillis() }, error),
  );
};

/** How a write sent straight to the server ended: taken, refused for good, or waiting for the outbox. */
export type Sent =
  | { readonly status: "taken" }
  | { readonly status: "refused"; readonly error: ApiError }
  | { readonly status: "waits"; readonly unreachable: boolean };

/** Sends a write directly to the server with `key`, applying the same refusal and retry rules as the outbox. */
export const sendDirect = <Name extends WriteName>(
  owner: string,
  operation: Name,
  input: WriteInput<Name>,
  key: string,
): Promise<Sent> =>
  runUnwrapped(
    tryPromise(() => send(WRITE_OPERATIONS[operation], input, key)).pipe(
      Effect.as<Sent>({ status: "taken" }),
      Effect.catchTag("BrowserOperationError", (err) => {
        const error = err.cause;
        if (!(error instanceof ApiError))
          return Effect.succeed<Sent>({ status: "waits", unreachable: true });
        if (endsSession(error.code) || error.code === UNSUPPORTED_CODE || error.retryable)
          return Effect.succeed<Sent>({ status: "waits", unreachable: false });
        return tryPromise(() => refuseSent(owner, operation, input, error)).pipe(
          Effect.as<Sent>({ status: "refused", error }),
        );
      }),
    ),
  );

const flushing = new Map<string, Promise<FlushStop>>();
const STORE_READ_WAIT = Duration.seconds(5);
const NO_PHOTO_CODE = "PHOTO_NOT_FOUND";
const PHOTO_TRANSFERS = 3;

const answered = <Answer>(
  owner: string,
  asked: () => Promise<Answer>,
): Effect.Effect<Answer, StoreSilent | BrowserOperationError> =>
  tryPromise(asked).pipe(
    Effect.timeoutOrElse({
      duration: STORE_READ_WAIT,
      orElse: () => Effect.fail(new StoreSilent(owner)),
    }),
  );

const left = (row: OutboxRow): void => {
  const photo = photoIdOf(row);
  if (photo !== undefined) forgetUploadFailed(photo);
  noteLeft(row);
};

/** Sets a row apart as refused once; returns true when this call moved it. */
const setApart = (
  store: NabomDb,
  row: StoredOutboxRow,
  refusal: Refusal,
): Effect.Effect<boolean, StoreSilent | BrowserOperationError> =>
  answered(row.owner, () =>
    store.transaction("rw", store.outbox, store.rejected, store.drafts, () =>
      store.outbox
        .get(row.seq)
        .then((held) =>
          held === undefined
            ? undefined
            : refuse(store, row, refusal).then((moved) =>
                store.outbox.delete(row.seq).then(() => moved),
              ),
        ),
    ),
  ).pipe(
    Effect.map((refused) => {
      if (refused !== undefined) noteRefused(refused);
      const photo = photoIdOf(row);
      if (photo !== undefined) failedOnWay(photo);
      left(row);
      return refused !== undefined;
    }),
  );

/** Clears `unsent` right before sending a photo row; returns false if it was removed meanwhile. */
const beginSending = (
  store: NabomDb,
  row: StoredOutboxRow,
): Effect.Effect<boolean, StoreSilent | BrowserOperationError> =>
  answered(row.owner, () =>
    store.transaction("rw", store.outbox, () =>
      store.outbox.get(row.seq).then((held) => {
        if (held === undefined) return false;
        const { unsent, ...sent } = held;
        return unsent === true ? store.outbox.put(sent).then(() => true) : true;
      }),
    ),
  );

/** Stops the line at a retryable failure and marks previously tried photos behind it as stopped. */
const stopAt = (
  store: NabomDb,
  owner: string,
  error: ApiError | NetworkError,
): Effect.Effect<"unreachable", StoreSilent | BrowserOperationError> =>
  answered(owner, () => store.outbox.where("owner").equals(owner).toArray()).pipe(
    Effect.map((rows) => {
      for (const row of rows) {
        const photo = photoIdOf(row);
        if (photo !== undefined && wasTried(photo)) notePhotoStopped(photo, error);
      }
      return "unreachable" as const;
    }),
  );

const clearApplied = (store: NabomDb, seq: number, photo: PhotoRow | undefined): Promise<boolean> =>
  store.transaction("rw", store.outbox, store.photos, () =>
    store.outbox.get(seq).then((held) =>
      held === undefined
        ? false
        : store.outbox
            .delete(seq)
            .then(() => (photo === undefined ? undefined : store.photos.delete(photo.id)))
            .then(() => true),
    ),
  );

const sendLine = (
  owner: string,
  hooks: FlushHooks,
): Effect.Effect<FlushStop, StoreSilent | BrowserOperationError> =>
  Effect.gen(function* () {
    /* the last row the line has come to */
    let after: number | undefined;
    /* what is left of the photos up to the next other write, or that write */
    let runRows: ReadonlyArray<StoredOutboxRow> = [];
    /* the last photo that could not be taken now: the line goes on with the photos behind it, and stops at another write */
    let photoError: ApiError | NetworkError | undefined;
    let failedInARow = 0;
    /* the photos of the rows that could not: what is behind them of the same photo (its detach) waits */
    const stuck = new Set<string>();
    const initialStore = openStoreOf(owner);
    if (initialStore === undefined) return "signed-out";
    yield* answered(owner, () => readyLine(initialStore, owner));
    for (;;) {
      const store = openStoreOf(owner);
      if (store === undefined) return "signed-out";
      if (runRows.length === 0) {
        runRows = yield* answered(owner, () => nextOnLine(store, owner, after));
        if (runRows.length === 0) return photoError === undefined ? "idle" : "unreachable";
        after = Math.max(...runRows.map((row) => row.seq));
      }
      // asked for again: the person may have taken one off since the run was read
      const next = runRows.slice(0, PHOTO_TRANSFERS).map((row) => row.seq);
      runRows = runRows.slice(PHOTO_TRANSFERS);
      const found = yield* answered(owner, () => store.outbox.bulkGet(next));
      const batch = found.filter((row) => row !== undefined);
      const [first] = batch;
      if (first === undefined) continue;
      if (photoError !== undefined && lineIdOf(first) === undefined)
        return yield* stopAt(store, owner, photoError);

      let photos: ReadonlyArray<PhotoRow | undefined> = [];
      for (const row of batch) sending.add(row.seq);
      const stopped = yield* Effect.gen(function* (): Effect.fn.Return<
        FlushStop | undefined,
        StoreSilent | BrowserOperationError
      > {
        photos = yield* answered(owner, () =>
          Promise.all(batch.map((row) => waitingPhoto(store, row))),
        );
        if (openStoreOf(owner) === undefined || hooks.maySend?.() === false) return "signed-out";
        const transfers = yield* Effect.all(
          photos.map((photo) =>
            photo === undefined
              ? Effect.succeed<BrowserOperationError | undefined>(undefined)
              : tryStep(() => transferPhoto(photo)),
          ),
          { concurrency: "unbounded" },
        );
        for (const [index, row] of batch.entries()) {
          if (openStoreOf(owner) === undefined || hooks.maySend?.() === false) return "signed-out";
          const operation = operationOf(row.operation);
          if (operation === undefined) return "unsupported";
          const { seq } = row;
          const photo = photos[index];
          const transferFailure = transfers[index];
          const line = lineIdOf(row);
          if (line !== undefined && stuck.has(line)) continue;
          if (
            line !== undefined &&
            transferFailure === undefined &&
            !(yield* beginSending(store, row))
          ) {
            left(row);
            continue;
          }
          const sendFailure =
            transferFailure ?? (yield* tryStep(() => send(operation, keptInput(row), row.key)));
          if (sendFailure === undefined) {
            failedInARow = 0;
            const applied: AppliedWrite = { ...row, head: heardHead() };
            tellApplied(applied);
            hooks.applied(applied);
            const stood = yield* answered(owner, () => clearApplied(store, seq, photo));
            const place = stood && photo !== undefined ? placeOfAttach(row) : undefined;
            if (place !== undefined) wentUp(place.day, place.id, place.order);
            left(row);
            continue;
          }
          const error = sendFailure.cause;
          if (error instanceof ApiError) {
            if (endsSession(error.code)) return "signed-out";
            if (error.code === UNSUPPORTED_CODE) return "unsupported";
            if (!error.retryable) {
              failedInARow = 0;
              if (row.ignoreMissing === true) {
                yield* answered(owner, () => store.outbox.delete(seq));
                left(row);
                if (error.code !== NO_PHOTO_CODE) hooks.rejected(row, error);
                continue;
              }
              if (yield* setApart(store, row, error)) hooks.rejected(row, error);
              continue;
            }
          }
          if (error instanceof NetworkError || error instanceof ApiError) {
            if (line === undefined) return yield* stopAt(store, owner, error);
            if (photo !== undefined) notePhotoStopped(photo.id, error);
            stuck.add(line);
            passOver(line);
            failedInARow += 1;
            photoError = error;
            continue;
          }
          const local = new LocalFailure(error);
          telemetry.exception(local.cause ?? local, { failure: "outbox-row" });
          const refusal = { code: UNREADABLE_CODE, message: local.message };
          if (yield* setApart(store, row, refusal)) hooks.rejected(row, refusal);
        }
        return photoError !== undefined && failedInARow >= PHOTO_TRANSFERS
          ? yield* stopAt(store, owner, photoError)
          : undefined;
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            for (const row of batch) sending.delete(row.seq);
            for (const photo of photos) if (photo !== undefined) clearProgress(photo.id);
          }),
        ),
      );
      if (stopped !== undefined) return stopped;
    }
  });

const stopOnError = (owner: string, error?: unknown): FlushStop => {
  if (openStoreOf(owner) === undefined) return "signed-out";
  if (error !== undefined && !(error instanceof StoreSilent)) reportHandled("outbox", error);
  return "unreadable";
};

const run = (owner: string, hooks: FlushHooks): Promise<FlushStop> =>
  runBrowser(
    Effect.gen(function* () {
      let stop: FlushStop;
      do {
        forgetAsked();
        stop = yield* sendLine(owner, hooks);
      } while (stop === "unreachable" && anyAskedAgain());
      return stop;
    }).pipe(
      Effect.catchTags({
        StoreSilent: () => Effect.sync(() => stopOnError(owner)),
        BrowserOperationError: (err) => Effect.sync(() => stopOnError(owner, err.cause)),
      }),
    ),
  );

/** `steal`: the window that sends has not finished for too long, and this one sends in its place. */
export const flush = (
  owner: string,
  hooks: FlushHooks,
  options: { readonly steal?: boolean } = {},
): Promise<FlushStop> => {
  const running = flushing.get(owner);
  if (running !== undefined) return running;
  // failure-policy: the lock itself failed (a browser that has the API and will not give it): the same stop as a store that fails, told to PostHog once and tried again
  const started = alone<FlushStop>(owner, options.steal === true, () => run(owner, hooks))
    .catch((error: unknown): FlushStop => {
      reportHandled("outbox", error);
      return "unreadable";
    })
    .then((reason) => {
      hooks.stopped(reason);
      return reason;
    })
    .finally(() => flushing.delete(owner));
  flushing.set(owner, started);
  return started;
};
