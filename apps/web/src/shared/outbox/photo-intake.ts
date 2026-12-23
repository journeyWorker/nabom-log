import { newId, uuidv7 } from "../lib/ids.ts";
import { PhotoUnreadable, reducePhoto, type ReducedPhoto } from "../lib/image/index.ts";
import { reportDeviceWriteFailure, reportPhotoFailure } from "../telemetry/index.ts";
import {
  StoreClosed,
  openStoreOf,
  type NabomDb,
  type PhotoIntakeRow,
  type PhotoSlotFailure,
  type PhotoSlotRow,
} from "./db.ts";
import { keepWithin } from "./keep-within.ts";
import { enqueueReducedPhoto } from "./outbox.ts";
import { beginMaking, endMaking, workOf } from "./photo-batches.ts";
import { photoIdOf } from "./photo-line.ts";
import {
  current,
  readPicked,
  reportUnread,
  type DateFields,
  type PickedFile,
  type Stage,
} from "./photo-reads.ts";
import { placesToFill, replaceInTurn } from "./photo-replace.ts";
import {
  drawPlace,
  forgetPlaces,
  heldPlaces,
  keepPlaces,
  markPlace,
  orderOfPlace,
  unfailed,
} from "./photo-slots.ts";
import type { PhotoReplace } from "./photo-status.ts";
import { photoBlob } from "./photos.ts";

/** A photo whose original the device still has, to be made again. */
export interface PhotoRetry {
  readonly id: string;
}
/** What a photo's attach is put on the line with. */
export type PhotoAttachInput = PhotoIntakeRow["input"] & { readonly order?: number };

/** What a pick is made of besides its files. */
export interface PhotoPick {
  readonly date: DateFields;
  readonly files: ReadonlyArray<File | PhotoRetry>;
  /** `다른 사진 고르기`: the photo the first file takes the place of. */
  readonly replace?: PhotoReplace | undefined;
  /** The orders of the day's photos as far as the reads on the screen know them. */
  readonly known: ReadonlyArray<number>;
}

/** Who is told of a pick as it goes; how far its photos have come is told by `photo-batches.ts`. */
export interface PhotoIntakeHooks {
  /** A photo is on the line. */
  readonly onLine: (input: PhotoAttachInput) => void;
  /** A photo picked for the place of another could not be read (`PhotoUnreadable`) or kept: the other one stands. */
  readonly unkept: (error: unknown) => void;
  /** The server may have the photo another took the place of: its detach is on the line. */
  readonly detached: () => void;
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

/** A file picked now: its read has begun, its place is being written. Keeps the original once both have ended. */
async function stagePicked(
  stage: Stage,
  date: DateFields,
  { id, source, reading, owned }: PickedFile,
  placed: Promise<void>,
): Promise<string | undefined> {
  const { store, owner, within, signal } = stage;
  const read = await reading;
  await placed;
  if ("error" in read) {
    if (signal.aborted) return undefined;
    reportUnread(read.error, source);
    await markPlace(store, owner, id, "read", within);
    endMaking(date.day, id, "failed");
    return undefined;
  }
  await owned;
  if (!current(stage)) return undefined;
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
      },
    );
    drawPlace(store, owner, id, (row) => ({ ...row, original: true }));
    return id;
  } catch (error) {
    if (!current(stage)) return undefined;
    reportDeviceWriteFailure("photos.attach", error);
    const place = heldPlaces(store).get(id);
    if (place !== undefined) place.original = file;
    await markPlace(store, owner, id, "storage", within);
    endMaking(date.day, id, "failed");
    return undefined;
  }
}

/** A photo asked for again, from the original the device or this page still has. */
async function stageAgain(
  stage: Stage,
  date: DateFields,
  id: string,
  owned: Promise<void>,
): Promise<string | undefined> {
  const { store, owner, within } = stage;
  await owned;
  if (!current(stage)) return undefined;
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
        return true;
      },
    );
    // done with meanwhile: another window made it, or the person erased it
    if (!found) {
      forgetPlaces(store, owner, [id]);
      endMaking(date.day, id, "gone");
      return undefined;
    }
    if (place !== undefined) {
      delete place.original;
      delete place.failed;
    }
    drawPlace(store, owner, id, (row) => ({ ...unfailed(row), original: true }));
    return id;
  } catch (error) {
    if (!current(stage)) return undefined;
    reportDeviceWriteFailure("photos.attach", error);
    await markPlace(store, owner, id, "storage", within);
    endMaking(date.day, id, "failed");
    return undefined;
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
async function finish(
  stage: Stage,
  id: string,
  onLine: PhotoIntakeHooks["onLine"],
): Promise<"line" | "failed" | "gone"> {
  const { store, owner, within, signal } = stage;
  try {
    const row = await store.photoIntake.get(id);
    if (row === undefined || !current(stage)) return "gone";
    const file = photoBlob(row.file);
    let reduced: ReducedPhoto;
    try {
      reduced = await reducePhoto(file, signal);
    } catch (error) {
      if (!current(stage)) return "gone";
      reportPhotoFailure(error, file);
      await failReduction(
        store,
        owner,
        row,
        error instanceof PhotoUnreadable ? error.why : "other",
        within,
      );
      return "failed";
    }
    if (!current(stage)) return "gone";
    const input = await enqueueReducedPhoto(
      store,
      owner,
      row,
      reduced,
      within,
      heldPlaces(store).get(id)?.order,
    );
    if (input === undefined) return "gone";
    forgetPlaces(store, owner, [id]);
    onLine(input);
    return "line";
  } catch (error) {
    if (!current(stage)) return "gone";
    reportDeviceWriteFailure("photos.attach", error);
    await markPlace(store, owner, id, "storage", within);
    return "failed";
  }
}

/** A row that a resume may work on: under its own lock, so never one a pick holds. `held` is given the ones that are, to be looked at again once they are let go. */
const unheld = async <Result>(
  held: string[],
  id: string,
  work: () => Promise<Result>,
): Promise<Result | undefined> =>
  typeof navigator.locks === "undefined"
    ? work()
    : navigator.locks.request(rowLock(id), { ifAvailable: true }, (lock) => {
        if (lock !== null) return work();
        held.push(id);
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
async function judgePlaces(stage: Stage, held: string[]): Promise<void> {
  const { store, owner, within } = stage;
  if (!current(stage)) return;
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
    if (!current(stage)) return;
    // nothing to judge, and a lock held on it here would make another window's resume pass its original over
    if (original || failed !== undefined || leftToPage(store, id)) continue;
    const lost = await unheld(held, id, () =>
      keepWithin(
        owner,
        within,
        (keep) => store.transaction("rw", store.photoSlots, keep),
        async () => {
          const slot = await store.photoSlots.get(id);
          if (slot === undefined || slot.original || slot.failed !== undefined) return undefined;
          await store.photoSlots.put({ ...slot, failed: "read", closed: true });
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
  }
}

/** When a photo was picked, by its id (a UUIDv7 says it in its first 48 bits). */
const pickedAt = (id: string): number =>
  Number.parseInt(
    id
      .slice(id.indexOf("_") + 1)
      .replaceAll("-", "")
      .slice(0, 12),
    16,
  ) || Date.now();

/**
 * An original kept without a place (by a build before there were any, or on a device that would not take it) gets one
 * before it is made small: its day shows the photo, and says so when it does not get on.
 */
const givePlace = (
  { store, owner, within }: Stage,
  id: string,
): Promise<PhotoSlotRow | undefined> =>
  keepWithin(
    owner,
    within,
    (keep) => store.transaction("rw", store.photoIntake, store.photoSlots, keep),
    async () => {
      const row = await store.photoIntake.get(id);
      if (row === undefined) return undefined;
      const slot = { id, day: row.input.day, order: pickedAt(id), original: true };
      await store.photoSlots.add(slot);
      return slot;
    },
  );

/** Makes the kept originals small: one with no failure; a failed one waits for the person. */
async function resume(
  stage: Stage,
  held: string[],
  onLine: PhotoIntakeHooks["onLine"],
): Promise<void> {
  const { store } = stage;
  const [originals, slots] = await Promise.all([
    store.photoIntake.toCollection().primaryKeys(),
    store.photoSlots.toArray(),
  ]);
  const failed = new Set(slots.filter((slot) => slot.failed !== undefined).map((slot) => slot.id));
  const days = new Map(slots.map((slot) => [slot.id, slot.day]));
  const left = originals.filter((id) => !failed.has(id) && !leftToPage(store, id));
  // they are counted together from the first one on, as a pick is; the ones a pick of this window makes are counted there
  const counted = left.flatMap((id) => {
    const day = days.get(id);
    return day === undefined || workOf(day)?.making.has(id) === true ? [] : [{ id, day }];
  });
  for (const { id, day } of counted) beginMaking(day, [id], false);
  const day = new Map(counted.map((each) => [each.id, each.day]));
  try {
    for (const id of left) {
      if (!current(stage)) return;
      const how = await unheld(held, id, async () => {
        // failure-policy: a device that does not take the place still has the original, which is made small without one
        const slot =
          (await store.photoSlots.get(id)) ?? (await givePlace(stage, id).catch(() => undefined));
        return slot?.failed === undefined ? finish(stage, id, onLine) : "gone";
      });
      endMaking(day.get(id) ?? "", id, how ?? "gone");
    }
  } finally {
    for (const each of counted) endMaking(each.day, each.id, "gone");
  }
}

/**
 * One reducer per account across tabs. A closed tab releases the lock; what it left is resumed from IndexedDB by the next
 * launch, or by another window that is open. `work` begins when it is this window's turn.
 */
const inTurn = ({ owner, signal }: Stage, work: () => Promise<void>): Promise<void> =>
  typeof navigator.locks === "undefined"
    ? work()
    : navigator.locks.request(`nabom-photos:${owner}`, { signal }, work);

export async function pickPhotoIntake(
  owner: string,
  pick: PhotoPick,
  within: number,
  signal: AbortSignal,
  { onLine, unkept, detached }: PhotoIntakeHooks,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined || signal.aborted) return;
  const { date, files, known, replace } = pick;
  const { day } = date;
  const stage: Stage = { store, owner, within, signal };
  const rows = pickRows();
  const batch = uuidv7();
  const olds = replace === undefined ? [] : placesToFill(owner, replace.id);
  let said = false;
  const say: PhotoReplace["done"] = (how) => {
    if (said) return;
    said = true;
    replace?.done(how);
  };
  // In this order, and waiting for none: the locks of the rows, the places, the reads. A read that begins late can
  // fail on some devices, so the places are not waited for before it.
  const items = files.map((source) => {
    const id = source instanceof File ? newId("pho") : source.id;
    return { id, source, owned: rows.own(id) };
  });
  const ids = items.map((item) => item.id);
  beginMaking(day, ids, true);
  try {
    const picked = items.flatMap((item) => (item.source instanceof File ? [item.id] : []));
    // the files that take the place of an old photo have no place of their own until they are read; what is left over has
    // one now, behind the orders the others would take if their old photos were gone
    const lead = Math.min(olds.length, picked.length);
    const added = picked.slice(lead);
    const placed =
      added.length === 0
        ? Promise.resolve()
        : keepPlaces(store, owner, day, added, known, within, { batch, lead });
    const until = AbortSignal.any([signal, AbortSignal.timeout(40_000)]);
    // Start every read now. Each successful read goes straight to IndexedDB before any worker runs.
    const reads: PickedFile[] = [];
    const again: Array<Promise<string | undefined>> = [];
    for (const { id, source, owned } of items)
      if (source instanceof File)
        reads.push({ id, source, owned, reading: readPicked(source, until) });
      else again.push(stageAgain(stage, date, id, owned));
    const replaced = replaceInTurn(
      stage,
      date,
      batch,
      reads.slice(0, lead).map((each, index) => ({ picked: each, old: olds[index] as string })),
      async (each, index) => {
        await placed;
        const behind = added[0] === undefined ? undefined : orderOfPlace(store, owner, added[0]);
        const order = behind === undefined ? undefined : behind - lead + index;
        return stagePicked(
          stage,
          date,
          each,
          keepPlaces(store, owner, day, [each.id], known, within, { batch, order }),
        );
      },
      { say, unkept, detached },
    );
    const [first, ...rest] = await Promise.all([
      replaced,
      ...reads.slice(lead).map((each) => stagePicked(stage, date, each, placed)),
      ...again,
    ]);
    if (!current(stage)) return;
    const staged = [...first, ...rest.flatMap((id) => id ?? [])];
    if (staged.length === 0) return;
    try {
      // A resume takes a row only when no pick holds it, and holds it while it works on it. A row a pick makes is kept only
      // once the pick holds its lock, and the keys are read before the row is claimed, so a free row is one whose pick is
      // gone (its window closed, or the person went on). A retried row existed before its new pick asked for it: a resume
      // that claimed it first ends it, and the retry finds it gone.
      await inTurn(stage, async () => {
        for (const id of staged) {
          if (!current(stage)) return;
          endMaking(day, id, await finish(stage, id, onLine));
        }
      });
    } catch (error) {
      if (!current(stage)) return;
      reportDeviceWriteFailure("photos.attach", error);
    }
  } finally {
    say("unchanged");
    for (const id of ids) endMaking(day, id, "gone");
    rows.release();
  }
}

/* the judging under way on this page */
let judging: Promise<void> | undefined;

/**
 * One judging at a time on a page: two at once would share out the rows a closed window left, and say them apart. With
 * none under way it starts at once.
 */
const judgeInTurn = (stage: Stage, held: string[]): Promise<void> => {
  const pass = judging?.then(() => judgePlaces(stage, held)) ?? judgePlaces(stage, held);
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
  onLine: PhotoIntakeHooks["onLine"],
  /* asked for once rows this resume found held are let go */
  again: () => void,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined) return;
  const held: string[] = [];
  const stage: Stage = { store, owner, within, signal };
  try {
    // judged before the reducer's turn: while another window makes photos small, a lost place must not go on turning
    try {
      await judgeInTurn(stage, held);
    } catch (error) {
      if (error instanceof StoreClosed || !current(stage)) throw error;
      // failure-policy: a silent store's places wait for the next look; the originals are still made small now
      reportDeviceWriteFailure("photos.attach", error);
    }
    whenLetGo(held.splice(0), signal, again);
    await inTurn(stage, () => resume(stage, held, onLine));
  } catch (error) {
    if (!current(stage)) return;
    reportDeviceWriteFailure("photos.attach", error);
  }
  // the originals found held in the reducer's turn
  whenLetGo(held, signal, again);
}
