import { newId } from "../lib/ids.ts";
import {
  photoErrorName,
  PhotoUnreadable,
  reducePhoto,
  type ReducedPhoto,
} from "../lib/image/index.ts";
import { reportDeviceWriteFailure, reportPhotoFailure } from "../telemetry/index.ts";
import {
  StoreClosed,
  openStoreOf,
  type NabomDb,
  type PhotoFileBytes,
  type PhotoIntakeRow,
  type PhotoSlotFailure,
  type PhotoSlotRow,
} from "./db.ts";
import { keepWithin } from "./keep-within.ts";
import { enqueueReducedPhoto, photoIdOf } from "./outbox.ts";
import {
  drawPlace,
  forgetPlaces,
  heldPlaces,
  keepPlaces,
  markPlace,
  orderOfPlace,
  placesTakenBy,
  unfailed,
  type PhotoFill,
} from "./photo-slots.ts";
import { photoBlob } from "./photos.ts";

/** A photo whose original the device still has, to be made again. */
export interface PhotoRetry {
  readonly id: string;
}
/** A picked photo that did not get on: its place, and why. `order` is missing for a photo kept without a place. */
export interface PhotoIntakeFailure {
  readonly why: PhotoSlotFailure;
  readonly id: string;
  readonly order?: number | undefined;
}
export type PhotoIntakeResult =
  | { readonly input: PhotoIntakeRow["input"] & { readonly order?: number } }
  | PhotoIntakeFailure
  | { readonly skipped: true };

type Outcome = (result: PhotoIntakeResult) => void;
type DateFields = Omit<PhotoIntakeRow["input"], "id">;

/** What a pick is made of besides its files. */
export interface PhotoPick {
  readonly date: DateFields;
  readonly files: ReadonlyArray<File | PhotoRetry>;
  /** The places of photos that could not be read: the first files take them over, in turn. */
  readonly fill?: ReadonlyArray<PhotoFill>;
  /** The orders of the day's photos as far as the reads on the screen know them. */
  readonly known: ReadonlyArray<number>;
}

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

const current = (store: NabomDb, owner: string, signal: AbortSignal): boolean =>
  !signal.aborted && openStoreOf(owner) === store;

/** What one stage of a pick has to work with. */
interface Stage {
  readonly store: NabomDb;
  readonly owner: string;
  readonly within: number;
  readonly signal: AbortSignal;
  /** Where a resume puts the rows it finds held, to look at them again once they are let go. */
  readonly held?: string[];
}

const failureAt = (
  { store, owner }: Stage,
  id: string,
  why: PhotoSlotFailure,
): PhotoIntakeFailure => ({ why, id, order: orderOfPlace(store, owner, id) });

/** A file picked now: its read has begun, its place is being written. Keeps the original once both have ended. */
async function stagePicked(
  stage: Stage,
  date: DateFields,
  id: string,
  source: File,
  reading: Promise<{ readonly file: PhotoFileBytes } | { readonly error: unknown }>,
  owned: Promise<void>,
  placed: Promise<void>,
): Promise<string | PhotoIntakeFailure | undefined> {
  const { store, owner, within, signal } = stage;
  const read = await reading;
  await placed;
  if ("error" in read) {
    if (signal.aborted) return undefined;
    reportPhotoFailure(
      new PhotoUnreadable("the picked photo could not be read", "other", {
        stage: "read",
        errorName: photoErrorName(read.error),
      }),
      source,
    );
    await markPlace(store, owner, id, "read", within);
    return failureAt(stage, id, "read");
  }
  await owned;
  if (!current(store, owner, signal)) return undefined;
  const { file } = read;
  try {
    await keepWithin(
      owner,
      within,
      (keep) => store.transaction("rw", store.photoIntake, store.photoSlots, keep),
      async () => {
        await store.photoIntake.add({ id, input: { ...date, id }, file });
        const slot = await store.photoSlots.get(id);
        if (slot !== undefined) await store.photoSlots.put({ ...unfailed(slot), original: true });
        // the new photo is kept: a place it took over that the pick's own write left goes now
        await store.photoSlots.bulkDelete(placesTakenBy(store, id));
      },
    );
    drawPlace(store, owner, id, (row) => ({ ...row, original: true }));
    return id;
  } catch (error) {
    if (!current(store, owner, signal)) return undefined;
    reportDeviceWriteFailure("photos.attach", error);
    const place = heldPlaces(store).get(id);
    if (place !== undefined) place.original = file;
    await markPlace(store, owner, id, "storage", within);
    return failureAt(stage, id, "storage");
  }
}

/** A photo asked for again, from the original the device or this page still has. */
async function stageAgain(
  stage: Stage,
  date: DateFields,
  id: string,
  owned: Promise<void>,
): Promise<string | PhotoIntakeResult | undefined> {
  const { store, owner, within, signal } = stage;
  await owned;
  if (!current(store, owner, signal)) return undefined;
  const place = heldPlaces(store).get(id);
  try {
    const found = await keepWithin(
      owner,
      within,
      (keep) => store.transaction("rw", store.photoIntake, store.photoSlots, keep),
      async () => {
        const kept = (await store.photoIntake.where("id").equals(id).count()) > 0;
        if (!kept) {
          if (place?.original === undefined) return false;
          // a row the store took and no longer has was erased, or chosen for again, in another window: it stays gone
          if (place.written === true && (await store.photoSlots.get(id)) === undefined)
            return false;
          await store.photoIntake.add({ id, input: { ...date, id }, file: place.original });
        }
        const slot = await store.photoSlots.get(id);
        if (slot !== undefined) await store.photoSlots.put({ ...unfailed(slot), original: true });
        await store.photoSlots.bulkDelete(placesTakenBy(store, id));
        return true;
      },
    );
    // done with meanwhile: another window made it, or the person erased it
    if (!found) {
      forgetPlaces(store, owner, [id]);
      return { skipped: true };
    }
    if (place !== undefined) {
      delete place.original;
      delete place.failed;
    }
    drawPlace(store, owner, id, (row) => ({ ...unfailed(row), original: true }));
    return id;
  } catch (error) {
    if (!current(store, owner, signal)) return undefined;
    reportDeviceWriteFailure("photos.attach", error);
    await markPlace(store, owner, id, "storage", within);
    return failureAt(stage, id, "storage");
  }
}

/**
 * Says on the place that the photo could not be made small. The original stays beside a place only when a second try
 * may help and there is a place to ask for it from; a photo kept without one is held by this page, as before.
 */
async function failReduction(
  store: NabomDb,
  owner: string,
  row: PhotoIntakeRow,
  why: PhotoSlotFailure,
  within: number,
): Promise<void> {
  const { id } = row;
  const original = await keepWithin(
    owner,
    within,
    (keep) => store.transaction("rw", store.photoIntake, store.photoSlots, keep),
    async () => {
      const slot = await store.photoSlots.get(id);
      const stays = why === "other" && slot !== undefined;
      if (!stays) await store.photoIntake.delete(id);
      if (slot !== undefined) await store.photoSlots.put({ ...slot, failed: why, original: stays });
      return stays;
    },
  );
  if (why === "other" && !original) {
    const places = heldPlaces(store);
    places.set(id, { ...places.get(id), original: row.file });
  }
  drawPlace(store, owner, id, (slot) => ({ ...slot, failed: why, original }));
}

/** When a reduction succeeds, commit the new files and the attach together before forgetting the original. */
async function finish(stage: Stage, id: string): Promise<PhotoIntakeResult> {
  const { store, owner, within, signal } = stage;
  try {
    const row = await store.photoIntake.get(id);
    if (row === undefined || !current(store, owner, signal)) return { skipped: true };
    const file = photoBlob(row.file);
    let reduced: ReducedPhoto;
    try {
      reduced = await reducePhoto(file, signal);
    } catch (error) {
      if (!current(store, owner, signal)) return { skipped: true };
      reportPhotoFailure(error, file);
      const why = error instanceof PhotoUnreadable ? error.why : "other";
      await failReduction(store, owner, row, why, within);
      return failureAt(stage, id, why);
    }
    if (!current(store, owner, signal)) return { skipped: true };
    const input = await enqueueReducedPhoto(
      store,
      owner,
      row,
      reduced,
      within,
      heldPlaces(store).get(id)?.order,
    );
    if (input === undefined) return { skipped: true };
    forgetPlaces(store, owner, [id]);
    return { input };
  } catch (error) {
    if (!current(store, owner, signal)) return { skipped: true };
    reportDeviceWriteFailure("photos.attach", error);
    await markPlace(store, owner, id, "storage", within);
    return failureAt(stage, id, "storage");
  }
}

/** A row that a resume may work on: under its own lock, so never one a pick holds. */
const unheld = async <Result>(
  { held }: Stage,
  id: string,
  work: () => Promise<Result>,
): Promise<Result | undefined> =>
  typeof navigator.locks === "undefined"
    ? work()
    : navigator.locks.request(rowLock(id), { ifAvailable: true }, (lock) => {
        if (lock !== null) return work();
        held?.push(id);
        return undefined;
      });

/* the rows this page is waiting on, each once however often a resume finds it held */
const awaited = new Set<string>();

/**
 * Calls `again` as each of `rows` is let go, so what a closed window left does not wait for a pick that goes on. A window
 * that has just been closed may still hold its locks when the one beside it comes to the front; they go together, so the
 * first look finds all of them free and says them at once.
 */
const whenLetGo = (rows: ReadonlyArray<string>, signal: AbortSignal, again: () => void): void => {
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
 * A row a resume leaves to this page: one whose photo it has said did not get on while the device has no mark of it (not
 * tried again and not said twice) and, without locks, every row a pick of this page holds.
 */
const leftToPage = (store: NabomDb, id: string): boolean => {
  const place = heldPlaces(store).get(id);
  return (
    place !== undefined && (place.failed !== undefined || typeof navigator.locks === "undefined")
  );
};

/**
 * What a resume finds of the places an earlier launch or a closed window left. A place
 * whose photo is already on its way, or whose original another version of the app took care of, is done with. A place that
 * was never filled, held by no pick, is one the app closed on before it kept the file: it says so. Each row is judged
 * under its own lock, so this waits for no reducer.
 */
async function judgePlaces(stage: Stage, outcome: Outcome): Promise<void> {
  const { store, owner, within, signal } = stage;
  if (!current(store, owner, signal)) return;
  // a store that does not answer ends this judging, so the ones waiting their turn are made
  const places = await keepWithin(
    owner,
    within,
    (keep) =>
      store.transaction(
        "rw",
        [store.photoSlots, store.outbox, store.photos, store.photoIntake],
        keep,
      ),
    async () => {
      const [slots, waiting, photos, originals] = await Promise.all([
        store.photoSlots.toArray(),
        store.outbox.where("owner").equals(owner).toArray(),
        store.photos.toCollection().primaryKeys(),
        store.photoIntake.toCollection().primaryKeys(),
      ]);
      const going = new Set<string>(photos);
      for (const row of waiting) {
        const id = photoIdOf(row);
        if (id !== undefined) going.add(id);
      }
      const left = new Set<string>(originals);
      const done = (slot: PhotoSlotRow): boolean =>
        going.has(slot.id) || (slot.original && !left.has(slot.id));
      await store.photoSlots.bulkDelete(slots.filter(done).map((slot) => slot.id));
      return slots.filter((slot) => !done(slot));
    },
  );
  for (const { id, original, failed } of places) {
    if (!current(store, owner, signal)) return;
    // nothing to judge, and a lock held on it here would make another window's resume pass its original over
    if (original || failed !== undefined || leftToPage(store, id)) continue;
    const lost = await unheld(stage, id, () =>
      keepWithin(
        owner,
        within,
        (keep) => store.transaction("rw", store.photoSlots, keep),
        async () => {
          const slot = await store.photoSlots.get(id);
          if (slot === undefined || slot.original || slot.failed !== undefined) return undefined;
          await store.photoSlots.put({ ...slot, failed: "read" });
          return slot;
        },
      ),
    );
    if (lost === undefined) continue;
    reportPhotoFailure(
      new PhotoUnreadable("the app closed before the picked photo was kept", "other", {
        stage: "resume",
        errorName: "PageClosed",
      }),
    );
    outcome({ why: "read", id, order: lost.order });
  }
}

/** Makes the kept originals small: one with no failure; a failed one waits for the person. */
async function resume(stage: Stage, outcome: Outcome): Promise<void> {
  const { store, owner, signal } = stage;
  for (const id of await store.photoIntake.toCollection().primaryKeys()) {
    if (!current(store, owner, signal)) return;
    if (leftToPage(store, id)) continue;
    const result = await unheld(stage, id, async () =>
      (await store.photoSlots.get(id))?.failed === undefined ? finish(stage, id) : undefined,
    );
    if (result !== undefined) outcome(result);
  }
}

/**
 * One reducer per account across tabs. A closed tab releases the lock; what it left is resumed from IndexedDB by the next
 * launch, or by another window that is open.
 */
async function drain(
  stage: Stage,
  picks: ReadonlyArray<string> | undefined,
  outcome: Outcome,
  /* done first, before the reducer's turn is waited for */
  first?: () => Promise<void>,
): Promise<void> {
  const { store, owner, signal } = stage;
  const run = async (): Promise<void> => {
    if (!current(store, owner, signal)) return;
    // A resume takes a row only when no pick holds it, and holds it while it works on it. A row a pick makes is kept only
    // once the pick holds its lock, and the keys are read before the row is claimed, so a free row is one whose pick is
    // gone (its window closed, or the person went on). A retried row existed before its new pick asked for it: a resume
    // that claimed it first ends it, and the retry finds it gone.
    if (picks === undefined) return resume(stage, outcome);
    for (const id of picks) {
      if (!current(store, owner, signal)) return;
      outcome(await finish(stage, id));
    }
  };
  try {
    await first?.();
    if (typeof navigator.locks === "undefined") await run();
    else await navigator.locks.request(`nabom-photos:${owner}`, { signal }, run);
  } catch (error) {
    if (!current(store, owner, signal)) return;
    reportDeviceWriteFailure("photos.attach", error);
    for (const id of picks ?? []) outcome(failureAt(stage, id, "storage"));
  }
}

export async function pickPhotoIntake(
  owner: string,
  pick: PhotoPick,
  within: number,
  signal: AbortSignal,
  outcome: Outcome,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined || signal.aborted) return;
  const { date, files, fill = [], known } = pick;
  const stage: Stage = { store, owner, within, signal };
  const rows = pickRows();
  try {
    // In this order, and waiting for none: the locks of the rows, the places, the reads. A read that begins late can
    // fail on some devices, so the places are not waited for before it.
    const items = files.map((source) => {
      const id = source instanceof File ? newId("pho") : source.id;
      return { id, source, owned: rows.own(id) };
    });
    const picked = items.filter((item) => item.source instanceof File).map((item) => item.id);
    const placed =
      picked.length === 0
        ? Promise.resolve()
        : keepPlaces(store, owner, date.day, picked, fill, known, within);
    const reading = AbortSignal.any([signal, AbortSignal.timeout(40_000)]);
    // Start every read now. Each successful read goes straight to IndexedDB before any worker runs.
    const staged = await Promise.all(
      items.map(({ id, source, owned }) =>
        source instanceof File
          ? stagePicked(
              stage,
              date,
              id,
              source,
              readPickedPhoto(source, reading).then(
                (file) => ({ file }),
                // failure-policy: told once the place is written, where the photo's failure is kept
                (error: unknown) => ({ error }),
              ),
              owned,
              placed,
            )
          : stageAgain(stage, date, id, owned),
      ),
    );
    if (!current(store, owner, signal)) return;
    const ids: string[] = [];
    for (const result of staged) {
      if (typeof result === "string") ids.push(result);
      else if (result !== undefined) outcome(result);
    }
    if (ids.length > 0) await drain(stage, ids, outcome);
  } finally {
    rows.release();
  }
}

/* the judging under way on this page */
let judging: Promise<void> | undefined;

/**
 * One judging at a time on a page: two at once would share out the rows a closed window left, and say them apart. With
 * none under way it starts at once.
 */
const judgeInTurn = (stage: Stage, outcome: Outcome): Promise<void> => {
  const pass = judging?.then(() => judgePlaces(stage, outcome)) ?? judgePlaces(stage, outcome);
  // failure-policy: the next one only waits for this one, whose failure is met by the resume that asked for it
  const over: Promise<void> = pass
    .catch(() => undefined)
    .then(() => {
      if (judging === over) judging = undefined;
    });
  judging = over;
  return pass;
};

export async function resumePhotoIntake(
  owner: string,
  within: number,
  signal: AbortSignal,
  outcome: Outcome,
  /* the places the app closed on have been told to `outcome`: the originals are made small only after this */
  placesJudged: () => void,
  /* asked for once rows this resume found held are let go */
  again: () => void,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined) return;
  const held: string[] = [];
  const stage: Stage = { store, owner, within, signal, held };
  // judged before the reducer's turn: while another window makes photos small, a lost place must not go on turning
  await drain(stage, undefined, outcome, async () => {
    try {
      await judgeInTurn(stage, outcome);
    } catch (error) {
      if (error instanceof StoreClosed || !current(store, owner, signal)) throw error;
      // failure-policy: a silent store's places wait for the next look; the originals are still made small now
      reportDeviceWriteFailure("photos.attach", error);
    }
    placesJudged();
    whenLetGo(held.splice(0), signal, again);
  });
  // the originals found held in the reducer's turn
  whenLetGo(held, signal, again);
}
