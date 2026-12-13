import { newId } from "../lib/ids.ts";
import { photoErrorName, PhotoUnreadable, reducePhoto } from "../lib/image/index.ts";
import { reportDeviceWriteFailure, reportPhotoFailure } from "../telemetry/index.ts";
import { openStoreOf, type NabomDb, type PhotoFileBytes, type PhotoIntakeRow } from "./db.ts";
import { keepWithin } from "./keep-within.ts";
import { enqueueReducedPhoto } from "./outbox.ts";
import { photoBlob } from "./photos.ts";

export type PhotoRetry = PhotoFileBytes | { readonly saved: string };
export type PhotoIntakeFailure =
  | { readonly why: "read" | "format" | "size" }
  | { readonly why: "storage" | "other"; readonly retry: PhotoRetry };
export type PhotoIntakeResult =
  | { readonly input: PhotoIntakeRow["input"] }
  | PhotoIntakeFailure
  | { readonly skipped: true };

type Outcome = (result: PhotoIntakeResult) => void;
type DateFields = Omit<PhotoIntakeRow["input"], "id">;

/** Read the provider once, synchronously starting the read on the picker event. */
async function readPickedPhoto(file: File, signal: AbortSignal): Promise<PhotoFileBytes> {
  signal.throwIfAborted();
  const reader = new FileReader();
  const { promise, resolve, reject } = Promise.withResolvers<ArrayBuffer>();
  const abort = () => reader.abort();
  reader.onload = () => resolve(reader.result as ArrayBuffer);
  reader.onerror = () => reject(reader.error);
  reader.onabort = () => reject(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  try {
    reader.readAsArrayBuffer(file);
    return { data: await promise, type: file.type };
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

/** The lock a pick holds on a row of its own while it lasts: a resume leaves that row to the pick, which shows how it ended. */
const rowLock = (id: string): string => `nabom-photo-row:${id}`;

/**
 * The rows of one pick. Each is held from before it is kept until the pick's drain ends (or its window closes), so a
 * resume that gets the reducer first, in this window or another, takes only rows no pick owns.
 */
function pickRows(): { readonly own: (id: string) => Promise<void>; readonly release: () => void } {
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

async function stage(
  store: NabomDb,
  owner: string,
  date: DateFields,
  source: File | PhotoRetry,
  within: number,
  signal: AbortSignal,
  reading: AbortSignal,
  own: (id: string) => Promise<void>,
): Promise<string | PhotoIntakeFailure | undefined> {
  if ("saved" in source) {
    await own(source.saved);
    return source.saved;
  }
  const id = newId("pho");
  let file: PhotoFileBytes;
  try {
    file = source instanceof File ? await readPickedPhoto(source, reading) : source;
  } catch (error) {
    if (signal.aborted) return undefined;
    reportPhotoFailure(
      new PhotoUnreadable("the picked photo could not be read", "other", {
        stage: "read",
        errorName: photoErrorName(error),
      }),
      source instanceof File ? source : undefined,
    );
    return { why: "read" };
  }
  await own(id);
  if (signal.aborted || openStoreOf(owner) !== store) return undefined;
  try {
    await keepWithin(
      owner,
      within,
      (keep) => store.transaction("rw", store.photoIntake, keep),
      () => store.photoIntake.add({ id, input: { ...date, id }, file }),
    );
    return id;
  } catch (error) {
    if (signal.aborted || openStoreOf(owner) !== store) return undefined;
    reportDeviceWriteFailure("photos.attach", error);
    return { why: "storage", retry: file };
  }
}

const current = (store: NabomDb, owner: string, signal: AbortSignal): boolean =>
  !signal.aborted && openStoreOf(owner) === store;

/** When a reduction succeeds, commit the new files and the attach together before forgetting the original. */
async function finish(
  store: NabomDb,
  owner: string,
  id: string,
  within: number,
  signal: AbortSignal,
): Promise<PhotoIntakeResult> {
  try {
    const row = await store.photoIntake.get(id);
    if (row === undefined || !current(store, owner, signal)) return { skipped: true };
    const file = photoBlob(row.file);
    let reduced: Awaited<ReturnType<typeof reducePhoto>>;
    try {
      reduced = await reducePhoto(file, signal);
    } catch (error) {
      if (!current(store, owner, signal)) return { skipped: true };
      reportPhotoFailure(error, file);
      await store.photoIntake.delete(id);
      const why = error instanceof PhotoUnreadable ? error.why : "other";
      return why === "other" ? { why, retry: row.file } : { why };
    }
    if (!current(store, owner, signal)) return { skipped: true };
    return (await enqueueReducedPhoto(store, owner, row, reduced, within))
      ? { input: row.input }
      : { skipped: true };
  } catch (error) {
    if (!current(store, owner, signal)) return { skipped: true };
    reportDeviceWriteFailure("photos.attach", error);
    return { why: "storage", retry: { saved: id } };
  }
}

/** One reducer per account across tabs. A closed tab releases the lock; the next launch resumes from IndexedDB. */
async function drain(
  store: NabomDb,
  owner: string,
  picks: ReadonlyArray<string> | undefined,
  within: number,
  signal: AbortSignal,
  outcome: Outcome,
): Promise<void> {
  const run = async (): Promise<void> => {
    if (!current(store, owner, signal)) return;
    if (picks !== undefined) {
      for (const id of picks) {
        if (!current(store, owner, signal)) return;
        outcome(await finish(store, owner, id, within, signal));
      }
      return;
    }
    // A resume takes a row only when no pick holds it, and holds it while it works on it. A row a pick makes is kept only
    // once the pick holds its lock, and the keys are read before the row is claimed, so a free row is one whose pick is
    // gone (its window closed, or the person went on). A retried row (`saved`) existed before its new pick asked for it:
    // a resume that claimed it first ends it, and the retry finds it gone.
    for (const id of await store.photoIntake.toCollection().primaryKeys()) {
      if (!current(store, owner, signal)) return;
      const result =
        typeof navigator.locks === "undefined"
          ? await finish(store, owner, id, within, signal)
          : await navigator.locks.request(rowLock(id), { ifAvailable: true }, (lock) =>
              lock === null ? undefined : finish(store, owner, id, within, signal),
            );
      if (result !== undefined) outcome(result);
    }
  };
  try {
    if (typeof navigator.locks === "undefined") await run();
    else await navigator.locks.request(`nabom-photos:${owner}`, { signal }, run);
  } catch (error) {
    if (!current(store, owner, signal)) return;
    reportDeviceWriteFailure("photos.attach", error);
    if (picks !== undefined)
      for (const id of picks) outcome({ why: "storage", retry: { saved: id } });
  }
}

export async function pickPhotoIntake(
  owner: string,
  date: DateFields,
  files: ReadonlyArray<File | PhotoRetry>,
  within: number,
  signal: AbortSignal,
  outcome: Outcome,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined || signal.aborted) return;
  const reading = AbortSignal.any([signal, AbortSignal.timeout(40_000)]);
  const rows = pickRows();
  try {
    // Start every read now. Each successful read goes straight to IndexedDB before any worker runs.
    const staged = await Promise.all(
      files.map((source) => stage(store, owner, date, source, within, signal, reading, rows.own)),
    );
    if (!current(store, owner, signal)) return;
    const ids: string[] = [];
    for (const result of staged) {
      if (typeof result === "string") ids.push(result);
      else if (result !== undefined) outcome(result);
    }
    if (ids.length > 0) await drain(store, owner, ids, within, signal, outcome);
  } finally {
    rows.release();
  }
}

export async function resumePhotoIntake(
  owner: string,
  within: number,
  signal: AbortSignal,
  outcome: Outcome,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store !== undefined) await drain(store, owner, undefined, within, signal, outcome);
}
