/**
 * The place of a picked photo that is not on its way to its day yet (`photoSlots`, one row each). It is written as the
 * person picks, before the file is read, and goes when the photo is in the outbox or the person erases it: a photo that
 * could not be read or made small keeps its place through a restart. The rows are the device's and the account's alone,
 * and are no photo of the day.
 *
 * What the screens draw is the store's rows, and over them the places this page holds itself: a pick's places before
 * the store has said it kept them, and the ones it would not take.
 */
import { PHOTO_ORDER_AHEAD_MS } from "@nabom/domain";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { reportDeviceWriteFailure } from "../telemetry/index.ts";
import {
  deviceStore,
  openStoreOf,
  type NabomDb,
  type PhotoFileBytes,
  type PhotoSlotFailure,
  type PhotoSlotRow,
} from "./db.ts";
import { keepWithin } from "./keep-within.ts";
import { useWatchedRows, watchedRows } from "./watched.ts";

/** A place to be taken over by a photo picked again. */
export interface PhotoFill {
  readonly id: string;
  readonly order: number;
}

/* the largest order this page has given */
let lastGiven = 0;

/**
 * The first order at or after `from` that stands after everything in `known` (all epoch milliseconds). One more than a
 * day ahead of this clock is passed over: the server would not take an order after it.
 */
const orderAfter = (from: number, known: Iterable<number>): number => {
  const reach = Date.now() + PHOTO_ORDER_AHEAD_MS;
  let at = from;
  for (const order of known) if (order >= at && order <= reach) at = order + 1;
  return at;
};

/** Gives `count` orders in a row after what is `known` of the day and what this page has given: the first of them. */
const giveOrders = (count: number, known: ReadonlyArray<number>): number => {
  const at = orderAfter(Date.now(), [...known, lastGiven]);
  lastGiven = at + count - 1;
  return at;
};

/** What this page alone holds of a place it picked. */
export interface HeldPlace {
  /** None for a photo kept without a place. */
  order?: number | undefined;
  /** The original the store would not take, or that has no row of its own: a second try makes the photo from it. */
  original?: PhotoFileBytes | undefined;
  /** The store took the place's row: one that is gone from it since was taken off by someone. */
  written?: boolean | undefined;
  /** The failure the store would not take the mark of. */
  failed?: PhotoSlotFailure | undefined;
}

const held = new WeakMap<NabomDb, Map<string, HeldPlace>>();

export const heldPlaces = (store: NabomDb): Map<string, HeldPlace> => {
  const found = held.get(store);
  if (found !== undefined) return found;
  const made = new Map<string, HeldPlace>();
  held.set(store, made);
  return made;
};

/* per store: the places a new choice took over, each with the photo that took it. None of them is drawn here from then
   on; one the store would not take off goes with the write that keeps its new photo, or when the person erases that */
const takenOver = new WeakMap<NabomDb, Map<string, string>>();

/** The places `id` took over. */
export const placesTakenBy = (store: NabomDb, id: string): string[] =>
  [...(takenOver.get(store) ?? [])].flatMap(([old, by]) => (by === id ? [old] : []));

export const photoSlotRows = watchedRows<PhotoSlotRow>(async (owner) => {
  const store = deviceStore(owner);
  const rows = await store.transaction("r", store.photoSlots, store.photoIntake, async () => {
    const [slots, originals] = await Promise.all([
      store.photoSlots.toArray(),
      store.photoIntake.toCollection().primaryKeys(),
    ]);
    const left = new Set<string>(originals);
    // an original that should be there and is not was taken care of by another version of the app: not drawn
    return slots.filter(
      (slot) => (!slot.original || left.has(slot.id)) && !takenOver.get(store)?.has(slot.id),
    );
  });
  return rows.map((row) => {
    const failed = heldPlaces(store).get(row.id)?.failed;
    return failed === undefined ? row : { ...row, failed };
  });
});

const NONE: ReadonlyArray<PhotoSlotRow> = [];
const paged = new WeakMap<NabomDb, ReadonlyArray<PhotoSlotRow>>();
const listeners = new Set<() => void>();

const setPaged = (
  store: NabomDb,
  update: (rows: ReadonlyArray<PhotoSlotRow>) => ReadonlyArray<PhotoSlotRow>,
): void => {
  paged.set(store, update(paged.get(store) ?? NONE));
  for (const each of listeners) each();
};

/** Draws a change (one that takes rows away or changes them) at once, before the store is asked again. */
const draw = (
  store: NabomDb,
  owner: string,
  update: (rows: ReadonlyArray<PhotoSlotRow>) => ReadonlyArray<PhotoSlotRow>,
): void => {
  setPaged(store, update);
  if (photoSlotRows.answered(owner)) photoSlotRows.change(owner, update);
};

/** The row without its failure: a second try is on its way. */
export const unfailed = (row: PhotoSlotRow): PhotoSlotRow => {
  const { failed: _, ...rest } = row;
  return rest;
};

export const drawPlace = (
  store: NabomDb,
  owner: string,
  id: string,
  change: (row: PhotoSlotRow) => PhotoSlotRow,
): void => draw(store, owner, (rows) => rows.map((row) => (row.id === id ? change(row) : row)));

/** These places are done with: not drawn any more, and nothing of them is held. */
export const forgetPlaces = (store: NabomDb, owner: string, ids: ReadonlyArray<string>): void => {
  for (const id of ids) heldPlaces(store).delete(id);
  draw(store, owner, (rows) => rows.filter((row) => !ids.includes(row.id)));
};

export const orderOfPlace = (store: NabomDb, owner: string, id: string): number | undefined =>
  heldPlaces(store).get(id)?.order ??
  photoSlotRows.rowsOf(owner).find((row) => row.id === id)?.order;

/**
 * Writes the places of one pick, in one transaction: a new one for each of `ids` after everything the device knows of
 * the day, except that the first ones take over the places of `fill`. Call it in the picking event: the places are drawn
 * at once. A store that does not take them leaves them to this page, which goes on with the pick all the same.
 */
export const keepPlaces = async (
  store: NabomDb,
  owner: string,
  day: string,
  ids: ReadonlyArray<string>,
  fill: ReadonlyArray<PhotoFill>,
  /** The orders of the day's photos as far as the reads on the screen know them. */
  known: ReadonlyArray<number>,
  within: number,
): Promise<void> => {
  const filled = fill.slice(0, ids.length);
  const gone = new Set(filled.map((each) => each.id));
  const taken = takenOver.get(store) ?? new Map<string, string>();
  takenOver.set(store, taken);
  filled.forEach(({ id: old }, at) => {
    const by = ids[at] as string;
    // one taken over again hands on what it had taken
    for (const earlier of placesTakenBy(store, old)) taken.set(earlier, by);
    taken.set(old, by);
  });
  const rows = (fresh: number): PhotoSlotRow[] =>
    ids.map((id, at) => ({
      id,
      day,
      order: filled[at]?.order ?? fresh + at - filled.length,
      original: false,
    }));
  const count = ids.length - filled.length;
  // what the screen draws before the store has answered is after what this page has given too, as what is kept is
  const drawn = rows(
    orderAfter(Date.now(), [
      ...known,
      ...photoSlotRows.rowsOf(owner).map((row) => row.order),
      lastGiven,
    ]),
  );
  const places = heldPlaces(store);
  for (const row of drawn) places.set(row.id, { order: row.order });
  for (const id of gone) places.delete(id);
  setPaged(store, (before) => [...before.filter((row) => !gone.has(row.id)), ...drawn]);
  if (photoSlotRows.answered(owner))
    photoSlotRows.change(owner, (before) => before.filter((row) => !gone.has(row.id)));

  let made: PhotoSlotRow[];
  let kept = true;
  try {
    made = await keepWithin(
      owner,
      within,
      (keep) => store.transaction("rw", store.photoSlots, store.outbox, keep),
      async () => {
        const [slots, waiting] = await Promise.all([
          store.photoSlots.toArray(),
          store.outbox.where("owner").equals(owner).toArray(),
        ]);
        const attaching = waiting.filter((row) => row.operation === "photos.attach");
        const onDay = [...slots, ...attaching.map((row) => row.input as Partial<PhotoSlotRow>)]
          .filter((each) => each.day === day)
          .flatMap((each) => (typeof each.order === "number" ? [each.order] : []));
        const next = rows(count === 0 ? 0 : giveOrders(count, [...known, ...onDay]));
        await store.photoSlots.bulkDelete(ids.flatMap((id) => placesTakenBy(store, id)));
        await store.photoSlots.bulkAdd(next);
        return next;
      },
    );
  } catch (error) {
    // failure-policy: the pick goes on as it did before there were places; only a restart forgets where they were
    kept = false;
    if (openStoreOf(owner) !== store) return;
    reportDeviceWriteFailure("photos.slot", error);
    made = rows(count === 0 ? 0 : giveOrders(count, known));
  }
  for (const row of made) places.set(row.id, { order: row.order, written: kept });
  const mine = new Set(ids);
  const others = (before: ReadonlyArray<PhotoSlotRow>) => before.filter((row) => !mine.has(row.id));
  if (kept && photoSlotRows.answered(owner)) {
    photoSlotRows.change(owner, (before) => [...others(before), ...made]);
    setPaged(store, others);
  } else setPaged(store, (before) => [...others(before), ...made]);
};

/** Says on the place why its photo did not get on. A store that does not take the mark leaves it to this page. */
export const markPlace = async (
  store: NabomDb,
  owner: string,
  id: string,
  failed: PhotoSlotFailure,
  within: number,
): Promise<void> => {
  let marked = false;
  try {
    marked = await keepWithin(
      owner,
      within,
      (keep) => store.transaction("rw", store.photoSlots, keep),
      async () => {
        const slot = await store.photoSlots.get(id);
        if (slot !== undefined) await store.photoSlots.put({ ...slot, failed });
        return slot !== undefined;
      },
    );
  } catch {
    // failure-policy: the row stays as it was on the device, and the next open reads it again
  }
  if (!marked) {
    // the device has no mark of it: this page draws it failed, and a resume here leaves the photo alone
    const places = heldPlaces(store);
    places.set(id, { ...places.get(id), failed });
  }
  drawPlace(store, owner, id, (row) => ({ ...row, failed }));
};

/** Whether this page holds the original of a place that the store would not take. */
export const holdsOriginal = (owner: string, id: string): boolean => {
  const store = openStoreOf(owner);
  return store !== undefined && heldPlaces(store).get(id)?.original !== undefined;
};

/** The person erases a place: its row and what is left of its photo. */
export const erasePhotoSlot = async (owner: string, id: string, within: number): Promise<void> => {
  const store = deviceStore(owner);
  await keepWithin(
    owner,
    within,
    (keep) => store.transaction("rw", store.photoSlots, store.photoIntake, keep),
    () =>
      Promise.all([
        // with the places it took over: the person is done with the photo they stood for
        store.photoSlots.bulkDelete([id, ...placesTakenBy(store, id)]),
        store.photoIntake.delete(id),
      ]),
  );
  forgetPlaces(store, owner, [id]);
};

/** The photos of these places are on their day, or were just taken off it: the places are done with. */
export const dropPhotoSlots = (owner: string, ids: ReadonlyArray<string>): void => {
  const store = openStoreOf(owner);
  if (store === undefined || ids.length === 0) return;
  forgetPlaces(store, owner, ids);
  // failure-policy: a row left behind is not drawn beside its photo, and the next open takes it away
  void store.photoSlots.bulkDelete([...ids]).catch(() => undefined);
};

/**
 * Keeps the person's places read while the app is open, so a day opened again draws them with its photos at once. Ends
 * with the call it gives back.
 */
export const watchPhotoSlots = (owner: string): (() => void) =>
  photoSlotRows.watch(owner, () => undefined);

/**
 * Calls `turnedUp` when a turning place shows that this page did not pick: another window's, which may be closed while
 * this one stays in front of the person and is never brought to it. A place marked failed that turns again shows anew.
 */
export const watchOthersPlaces = (owner: string, turnedUp: () => void): (() => void) => {
  const seen = new Set<string>();
  /* seen marked failed: whichever page picked it, that pick has ended, and another window may try it again */
  const ended = new Set<string>();
  return photoSlotRows.watch(owner, () => {
    const store = openStoreOf(owner);
    if (store === undefined) return;
    const mine = heldPlaces(store);
    let others = false;
    for (const { id, failed } of photoSlotRows.rowsOf(owner)) {
      if (failed !== undefined) {
        seen.delete(id);
        ended.add(id);
        continue;
      }
      if (seen.has(id) || (mine.has(id) && !ended.has(id))) continue;
      seen.add(id);
      others = true;
    }
    if (others) turnedUp();
  });
};

/** How long the first drawing of a day waits for the store's places. */
export const PLACES_WAIT_MS = 3000;

const subscribePaged = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * The person's places, to draw with the day's photos. `ready` once the store has said them, or did not in time: a visit
 * that was drawn without them takes no row that comes late (nothing moves that the person did not move), only the places
 * of its own picks.
 */
export const usePhotoSlots = (
  owner: string | undefined,
): { readonly ready: boolean; readonly rows: ReadonlyArray<PhotoSlotRow> } => {
  const kept = useWatchedRows(photoSlotRows, owner);
  const store = owner === undefined ? undefined : openStoreOf(owner);
  const page = useSyncExternalStore(subscribePaged, () =>
    store === undefined ? NONE : (paged.get(store) ?? NONE),
  );
  const answered = owner !== undefined && photoSlotRows.answered(owner);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (answered || late) return;
    const timer = setTimeout(() => setLate(true), PLACES_WAIT_MS);
    return () => clearTimeout(timer);
  }, [answered, late]);
  const rows = useMemo(() => {
    const mine =
      late && store !== undefined ? kept.filter((row) => heldPlaces(store).has(row.id)) : kept;
    const ids = new Set(mine.map((row) => row.id));
    return [...mine, ...page.filter((row) => !ids.has(row.id))];
  }, [kept, page, late, store]);
  return { ready: answered || late, rows };
};
