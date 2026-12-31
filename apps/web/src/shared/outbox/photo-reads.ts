/** What a pick of photos is worked on with, and the read of a picked file: the first thing done with it. */
import { Data, Effect } from "effect";
import { photoErrorName, PhotoUnreadable } from "../lib/image/index.ts";
import { type BrowserOperationError, runBrowser, tryPromise } from "../runtime/index.ts";
import { reportPhotoFailure } from "../telemetry/index.ts";
import { openStoreOf, type NabomDb, type PhotoFileBytes, type PhotoIntakeRow } from "./db.ts";
import { keepWithin } from "./keep-within.ts";

/** What one stage of a pick has to work with. */
export interface Stage {
  readonly store: NabomDb;
  readonly owner: string;
  readonly within: number;
  readonly signal: AbortSignal;
}

/** The person is still here, with the store the pick began on. */
export const current = ({ store, owner, signal }: Stage): boolean =>
  !signal.aborted && openStoreOf(owner) === store;

export type DateFields = Omit<PhotoIntakeRow["input"], "id">;

export type PickedRead = { readonly file: PhotoFileBytes } | { readonly error: unknown };

/** A file picked now, whose read has begun. */
export interface PickedFile {
  readonly id: string;
  readonly source: File;
  readonly reading: Promise<PickedRead>;
  /** The lock of its row is held. */
  readonly owned: Promise<void>;
}

class FileReadError extends Data.TaggedError("FileReadError")<{
  readonly cause: unknown;
}> {}

/** Read the provider once, synchronously starting the read on the picker event. */
const readFileEffect = (
  file: File,
  signal: AbortSignal,
): Effect.Effect<PhotoFileBytes, FileReadError> =>
  Effect.callback<PhotoFileBytes, FileReadError>((resume) => {
    if (signal.aborted) {
      resume(Effect.fail(new FileReadError({ cause: signal.reason })));
      return;
    }
    const reader = new FileReader();
    const abort = (): void => reader.abort();
    const cleanup = (): void => signal.removeEventListener("abort", abort);
    reader.onload = () => {
      cleanup();
      const { result } = reader;
      // read as an array buffer: a load has no other kind of result
      if (result === null || typeof result === "string")
        resume(Effect.fail(new FileReadError({ cause: reader.error })));
      else resume(Effect.succeed({ data: result, type: file.type }));
    };
    reader.onerror = () => {
      cleanup();
      resume(Effect.fail(new FileReadError({ cause: reader.error })));
    };
    reader.onabort = () => {
      cleanup();
      resume(Effect.fail(new FileReadError({ cause: signal.reason })));
    };
    signal.addEventListener("abort", abort, { once: true });
    try {
      reader.readAsArrayBuffer(file);
    } catch (cause) {
      cleanup();
      resume(Effect.fail(new FileReadError({ cause })));
    }
    return Effect.sync(() => {
      cleanup();
      if (reader.readyState === FileReader.LOADING) reader.abort();
    });
  });

/** Starts the read in this event; it ends with the file or with why there is none. */
export const readPicked = (file: File, signal: AbortSignal): Promise<PickedRead> =>
  runBrowser(
    readFileEffect(file, signal).pipe(
      Effect.match({
        onSuccess: (read): PickedRead => ({ file: read }),
        // failure-policy: told where the photo's place is known, by whoever waits for the read
        onFailure: ({ cause }): PickedRead => ({ error: cause }),
      }),
    ),
  );

export const reportUnread = (error: unknown, source: File): PhotoUnreadable => {
  const unread = new PhotoUnreadable("the picked photo could not be read", "other", {
    stage: "read",
    errorName: photoErrorName(error),
  });
  reportPhotoFailure(unread, source);
  return unread;
};

export const runTx = <A>(effect: Effect.Effect<A, BrowserOperationError>): Promise<A> =>
  runBrowser(
    effect.pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

type StoreTable = Parameters<NabomDb["transaction"]>[1];

export const tx = <A>(
  { store, owner, within }: Stage,
  tables: StoreTable | StoreTable[],
  work: Effect.Effect<A, BrowserOperationError>,
): Effect.Effect<A, BrowserOperationError> =>
  tryPromise(() =>
    keepWithin(
      owner,
      within,
      (keep) =>
        Array.isArray(tables)
          ? store.transaction("rw", tables, keep)
          : store.transaction("rw", tables, keep),
      () => runTx(work),
    ),
  );

export const intakeTx = <A>(stage: Stage, work: Effect.Effect<A, BrowserOperationError>) =>
  tx(stage, [stage.store.photoIntake, stage.store.photoSlots], work);

/** The lock a pick holds on a row of its own while it lasts: a resume leaves that row to the pick, which shows how it ended. */
const rowLock = (id: string): string => `nabom-photo-row:${id}`;

/**
 * The rows of one pick. Each is held from before it is kept until the pick's drain ends (or its window closes), so a
 * resume that gets the reducer first, in this window or another, takes only rows no pick owns.
 */
export function pickRows(): {
  readonly own: (id: string) => Promise<void>;
  readonly release: () => void;
} {
  const { promise: done, resolve: release } = Promise.withResolvers<void>();
  const own = (id: string): Promise<void> => {
    if (typeof navigator.locks === "undefined") return Promise.resolve();
    const { promise: held, resolve } = Promise.withResolvers<void>();
    void navigator.locks.request(rowLock(id), () => {
      resolve();
      return done;
    });
    return held;
  };
  return { own, release: () => release() };
}

/** A row that a resume may work on: under its own lock, so never one a pick holds. `held` is given the ones that are, to be looked at again once they are let go. */
export const unheldEffect = <Result>(
  held: string[],
  id: string,
  work: () => Effect.Effect<Result, BrowserOperationError>,
): Effect.Effect<Result | undefined, BrowserOperationError> =>
  typeof navigator.locks === "undefined"
    ? work()
    : tryPromise(() =>
        navigator.locks.request(rowLock(id), { ifAvailable: true }, (lock) => {
          if (lock !== null) return runTx(work());
          held.push(id);
          return undefined;
        }),
      );

/* the rows this page is waiting on, each once however often a resume finds it held */
const awaited = new Set<string>();

/**
 * Calls `again` as each of `rows` is let go, so what a closed window left does not wait for a pick that goes on. A window
 * that has just been closed may still hold its locks when the one beside it comes to the front; they go together, so the
 * first look finds all of them free and says them at once.
 */
export const whenLetGo = (
  rows: ReadonlyArray<string>,
  signal: AbortSignal,
  again: () => void,
): void => {
  for (const id of rows) {
    if (awaited.has(id)) continue;
    awaited.add(id);
    void navigator.locks
      .request(rowLock(id), { signal }, () => undefined)
      .then(
        () => {
          awaited.delete(id);
          again();
        },
        // failure-policy: the wait ends with the person's scope, and nobody is left to look for
        () => void awaited.delete(id),
      );
  }
};

/**
 * One reducer per account across tabs. A closed tab releases the lock; what it left is resumed from IndexedDB by the next
 * launch, or by another window that is open. `work` begins when it is this window's turn.
 */
export const inTurnEffect = (
  { owner, signal }: Stage,
  work: () => Effect.Effect<void, BrowserOperationError>,
): Effect.Effect<void, BrowserOperationError> =>
  typeof navigator.locks === "undefined"
    ? work()
    : tryPromise(() =>
        navigator.locks.request(`nabom-photos:${owner}`, { signal }, () => runTx(work())),
      );
