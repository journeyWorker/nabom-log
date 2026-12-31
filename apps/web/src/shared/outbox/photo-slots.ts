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
import { Duration, Effect } from "effect";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  afterDelay,
  type BrowserOperationError,
  nowMillis,
  runBrowser,
  tryPromise,
} from "../runtime/index.ts";
import { reportDeviceWriteFailure } from "../telemetry/index.ts";
import {
  deviceStore,
  openStoreOf,
  type NabomDb,
  type PhotoFileBytes,
  type PhotoIntakeRow,
  type PhotoSlotFailure,
  type PhotoSlotRow,
} from "./db.ts";
import { keepWithin } from "./keep-within.ts";
import { placeOfAttach } from "./photo-line.ts";
import { useWatchedRows, watchedRows } from "./watched.ts";

const runTx = <A>(effect: Effect.Effect<A, BrowserOperationError>): Promise<A> =>
  runBrowser(
    effect.pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

/* the largest order this page has given */
let lastGiven = 0;

/**
 * The first order at or after `from` that stands after everything in `known` (all epoch milliseconds). One more than a
 * day ahead of this clock is passed over: the server would not take an order after it.
 */
const orderAfter = (from: number, known: Iterable<number>): number => {
  const reach = nowMillis() + PHOTO_ORDER_AHEAD_MS;
  let at = from;
  for (const order of known) if (order >= at && order <= reach) at = order + 1;
  return at;
};

/** Gives `count` orders in a row after what is `known` of the day and what this page has given: the first of them. */
const giveOrders = (count: number, known: ReadonlyArray<number>): number => {
  const at = orderAfter(nowMillis(), [...known, lastGiven]);
  lastGiven = at + count - 1;
  return at;
};

/** What this page alone holds of a place it picked. */
export interface HeldPlace {
  /** None for a photo kept without a place. */
  order?: number | undefined;
  /** The original the store would not take: a second try makes the photo from it. */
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

export const photoSlotRows = watchedRows<PhotoSlotRow>((owner) =>
  runTx(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      const rows = yield* tryPromise(() =>
        store.transaction("r", store.photoSlots, store.photoIntake, () =>
          runTx(
            Effect.gen(function* () {
              const [slots, originals] = yield* Effect.all(
                [
                  tryPromise(() => store.photoSlots.toArray()),
                  tryPromise(() => store.photoIntake.toCollection().primaryKeys()),
                ],
                { concurrency: "unbounded" },
              );
              const left = new Set<string>(originals);
              // an original that should be there and is not was taken care of by another version of the app: not drawn
              return slots.filter((slot) => !slot.original || left.has(slot.id));
            }),
          ),
        ),
      );
      return rows.map((row) => {
        const failed = heldPlaces(store).get(row.id)?.failed;
        return failed === undefined ? row : { ...row, failed };
      });
    }),
  ),
);

const NONE: ReadonlyArray<PhotoSlotRow> = [];
const paged = new WeakMap<NabomDb, ReadonlyArray<PhotoSlotRow>>();
const pagedEvents = new EventTarget();

const setPaged = (
  store: NabomDb,
  update: (rows: ReadonlyArray<PhotoSlotRow>) => ReadonlyArray<PhotoSlotRow>,
): void => {
  paged.set(store, update(paged.get(store) ?? NONE));
  pagedEvents.dispatchEvent(new Event("change"));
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
  const { failed: _, closed: __, ...rest } = row;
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

const joined = (
  kept: ReadonlyArray<PhotoSlotRow>,
  page: ReadonlyArray<PhotoSlotRow>,
): ReadonlyArray<PhotoSlotRow> => {
  if (page.length === 0) return kept;
  const ids = new Set(kept.map((row) => row.id));
  return [...kept, ...page.filter((row) => !ids.has(row.id))];
};

/** The person's places as far as this page holds them now, without asking the store. */
export const placesOf = (owner: string): ReadonlyArray<PhotoSlotRow> => {
  const store = openStoreOf(owner);
  return joined(
    photoSlotRows.rowsOf(owner),
    (store === undefined ? undefined : paged.get(store)) ?? NONE,
  );
};

/** Places the store has just taken are drawn, and held as this page's own. */
export const drawKept = (
  store: NabomDb,
  owner: string,
  rows: ReadonlyArray<PhotoSlotRow>,
): void => {
  for (const row of rows) heldPlaces(store).set(row.id, { order: row.order, written: true });
  const mine = new Set(rows.map((row) => row.id));
  const others = (before: ReadonlyArray<PhotoSlotRow>) => before.filter((row) => !mine.has(row.id));
  if (photoSlotRows.answered(owner)) {
    photoSlotRows.change(owner, (before) => [...others(before), ...rows]);
    setPaged(store, others);
  } else setPaged(store, (before) => [...others(before), ...rows]);
};

/** Places the store would not take are drawn, and held by this page alone. */
const drawUnkept = (store: NabomDb, rows: ReadonlyArray<PhotoSlotRow>): void => {
  for (const row of rows) heldPlaces(store).set(row.id, { order: row.order, written: false });
  const mine = new Set(rows.map((row) => row.id));
  setPaged(store, (before) => [...before.filter((row) => !mine.has(row.id)), ...rows]);
};

/** When a photo was picked, by its id (a UUIDv7 says it in its first 48 bits). */
const pickedAt = (id: string): number =>
  Number.parseInt(
    id
      .slice(id.indexOf("_") + 1)
      .replaceAll("-", "")
      .slice(0, 12),
    16,
  ) || nowMillis();

/** The place of an original that has none on the device: where this page draws it, else by when it was picked. */
export const placeForOriginal = (store: NabomDb, { id, input }: PhotoIntakeRow): PhotoSlotRow => ({
  id,
  day: input.day,
  order: heldPlaces(store).get(id)?.order ?? pickedAt(id),
  original: true,
});

/**
 * An original kept without a place (by a build before there were any, or on a device that would not take it) gets one
 * before it is made small: its day shows the photo, and says so when it does not get on. A store that does not take the
 * place leaves it to this page. Nothing when the original is gone.
 */
export const givePlace = (
  store: NabomDb,
  owner: string,
  id: string,
  within: number,
): Promise<PhotoSlotRow | undefined> =>
  runTx(
    Effect.gen(function* () {
      const original = yield* tryPromise(() => store.photoIntake.get(id));
      if (original === undefined) return undefined;
      const slot = placeForOriginal(store, original);
      return yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", store.photoIntake, store.photoSlots, keep),
          () =>
            runTx(
              Effect.gen(function* () {
                if (
                  (yield* tryPromise(() => store.photoIntake.where("id").equals(id).count())) === 0
                )
                  return undefined;
                yield* tryPromise(() => store.photoSlots.add(slot));
                return slot;
              }),
            ),
        ),
      ).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => {
          // failure-policy: the original is made small all the same, and the next open gives it a place again
          if (openStoreOf(owner) !== store) return Effect.succeed(undefined);
          reportDeviceWriteFailure("photos.slot", cause);
          drawUnkept(store, [slot]);
          return Effect.succeed(slot);
        }),
      );
    }),
  );

/** How a pick's places stand to others. */
export interface PlacesAt {
  /** The pick they are of (`PhotoSlotRow.batch`). */
  readonly batch: string;
  /** Orders left free in front of the first: of the pick's files before it, which stand in places of their own for now. */
  readonly lead?: number;
  /** The order of the first, when one was left free for it. */
  readonly order?: number | undefined;
}

/**
 * Writes the places of one pick, in one transaction: one for each of `ids`, after everything the device knows of the
 * day. Call it in the picking event: the places are drawn at once. A store that does not take them leaves them to this
 * page, which goes on with the pick all the same.
 */
export const keepPlaces = (
  store: NabomDb,
  owner: string,
  day: string,
  ids: ReadonlyArray<string>,
  /** The orders of the day's photos as far as the reads on the screen know them. */
  known: ReadonlyArray<number>,
  within: number,
  at: PlacesAt = { batch: ids[0] ?? "" },
): Promise<void> =>
  runTx(
    Effect.gen(function* () {
      const { batch, lead = 0, order: given } = at;
      const rows = (first: number): PhotoSlotRow[] =>
        ids.map((id, index) => ({ id, day, order: first + index, original: false, batch }));
      const next = (after: ReadonlyArray<number>): number =>
        given ?? giveOrders(lead + ids.length, after) + lead;
      // what the screen draws before the store has answered is after what this page has given too, as what is kept is
      const drawn = rows(
        given ??
          orderAfter(nowMillis(), [
            ...known,
            ...photoSlotRows.rowsOf(owner).map((row) => row.order),
            lastGiven,
          ]) + lead,
      );
      const places = heldPlaces(store);
      for (const row of drawn) places.set(row.id, { order: row.order });
      setPaged(store, (before) => [...before, ...drawn]);

      yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", store.photoSlots, store.outbox, store.rejected, keep),
          () =>
            runTx(
              Effect.gen(function* () {
                const [slots, waiting, refused] = yield* Effect.all(
                  [
                    tryPromise(() => store.photoSlots.toArray()),
                    tryPromise(() => store.outbox.where("owner").equals(owner).toArray()),
                    tryPromise(() => store.rejected.where("owner").equals(owner).toArray()),
                  ],
                  { concurrency: "unbounded" },
                );
                // a refused photo keeps its place on the day: what is picked after it stands behind it
                const attaches = [...waiting, ...refused].flatMap(
                  (row) => placeOfAttach(row) ?? [],
                );
                const onDay = [...slots, ...attaches]
                  .filter((each) => each.day === day)
                  .map((each) => each.order);
                const kept = rows(next([...known, ...onDay]));
                yield* tryPromise(() => store.photoSlots.bulkAdd(kept));
                return kept;
              }),
            ),
        ),
      ).pipe(
        Effect.andThen((made) => Effect.sync(() => drawKept(store, owner, made))),
        Effect.catchTag("BrowserOperationError", ({ cause }) => {
          // failure-policy: the pick goes on as it did before there were places; only a restart forgets where they were
          if (openStoreOf(owner) !== store) return Effect.void;
          reportDeviceWriteFailure("photos.slot", cause);
          drawUnkept(store, rows(next(known)));
          return Effect.void;
        }),
      );
    }),
  );

/** Says on the place why its photo did not get on. A store that does not take the mark leaves it to this page. */
export const markPlace = (
  store: NabomDb,
  owner: string,
  id: string,
  failed: PhotoSlotFailure,
  within: number,
): Promise<void> =>
  runTx(
    Effect.gen(function* () {
      const marked = yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", store.photoSlots, keep),
          () =>
            runTx(
              Effect.gen(function* () {
                const slot = yield* tryPromise(() => store.photoSlots.get(id));
                if (slot !== undefined)
                  yield* tryPromise(() => store.photoSlots.put({ ...slot, failed }));
                return slot !== undefined;
              }),
            ),
        ),
      ).pipe(
        Effect.catchTag("BrowserOperationError", () =>
          // failure-policy: the row stays as it was on the device, and the next open reads it again
          Effect.succeed(false),
        ),
      );
      if (!marked) {
        // the device has no mark of it: this page draws it failed, and a resume here leaves the photo alone
        const places = heldPlaces(store);
        places.set(id, { ...places.get(id), failed });
      }
      drawPlace(store, owner, id, (row) => ({ ...row, failed }));
    }),
  );

/** Whether this page holds the original of a place that the store would not take. */
export const holdsOriginal = (owner: string, id: string): boolean => {
  const store = openStoreOf(owner);
  return store !== undefined && heldPlaces(store).get(id)?.original !== undefined;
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

const PLACES_WAIT = Duration.seconds(3);

/** How long the first drawing of a day waits for the store's places. */
export const PLACES_WAIT_MS = Duration.toMillis(PLACES_WAIT);

const subscribePaged = (listener: () => void): (() => void) => {
  pagedEvents.addEventListener("change", listener);
  return () => pagedEvents.removeEventListener("change", listener);
};

/** The person's places as the device and this page hold them now. */
export const usePlaces = (owner: string | undefined): ReadonlyArray<PhotoSlotRow> => {
  const kept = useWatchedRows(photoSlotRows, owner);
  const store = owner === undefined ? undefined : openStoreOf(owner);
  const page = useSyncExternalStore(subscribePaged, () =>
    store === undefined ? NONE : (paged.get(store) ?? NONE),
  );
  return useMemo(() => joined(kept, page), [kept, page]);
};

/**
 * The person's places, to draw with the day's photos. `ready` once the store has said them, or did not in time: a visit
 * that was drawn without them takes no row that comes late (nothing moves that the person did not move), only the places
 * of its own picks.
 */
export const usePhotoSlots = (
  owner: string | undefined,
): { readonly ready: boolean; readonly rows: ReadonlyArray<PhotoSlotRow> } => {
  const all = usePlaces(owner);
  const store = owner === undefined ? undefined : openStoreOf(owner);
  const answered = owner !== undefined && photoSlotRows.answered(owner);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (answered || late) return;
    return afterDelay(PLACES_WAIT, () => setLate(true));
  }, [answered, late]);
  const rows = useMemo(
    () => (late && store !== undefined ? all.filter((row) => heldPlaces(store).has(row.id)) : all),
    [all, late, store],
  );
  return { ready: answered || late, rows };
};
