/**
 * Taking a picked photo off its day (`떼기`, `지우기`, and `다른 사진 고르기`, which puts another in its place). What there
 * is to do depends on where the photo is, and that is looked at in the same transaction that does it:
 *
 * - a place (not on the line yet): the place and its original go;
 * - refused by the server: the refused record and the files go;
 * - on the line, its attach never sent: the attach goes, and there is nothing to tell the server;
 * - on the line, its attach sent with no answer heard: the attach goes, and a detach that is for the server alone
 *   (`ignoreMissing`) is put, for the server may have the photo;
 * - none of these: it has gone up, or is gone. `지우기` and `다른 사진 고르기` leave it alone; `떼기` puts a detach.
 *
 * A store that fails leaves everything as it was.
 */
import { Clock, Duration, Effect } from "effect";
import { uuidv7 } from "../lib/ids.ts";
import { todayOf } from "../lib/dates.ts";
import { type BrowserOperationError, nowMillis, runBrowser, tryPromise } from "../runtime/index.ts";
import {
  deviceStore,
  type NabomDb,
  type OutboxRow,
  type PhotoIntakeRow,
  type PhotoSlotRow,
  type RejectedRow,
} from "./db.ts";
import {
  noteCleared,
  noteDropped,
  noteLeft,
  notePicked,
  noteRefused,
  noteWaiting,
} from "./hooks.ts";
import { keepWithin } from "./keep-within.ts";
import { goTogether, takenOffWay } from "./photo-batches.ts";
import { lineIdOf, mergeDetached, photoIdOf, placeOfAttach } from "./photo-line.ts";
import { forgetUploadFailed, uploadFailureOf } from "./photo-progress.ts";
import { drawKept, forgetPlaces, heldPlaces } from "./photo-slots.ts";

/** What was taken off the device of one photo. */
export interface TakenOff {
  readonly id: string;
  readonly order: number;
  readonly batch: string | undefined;
  readonly attaches: ReadonlyArray<OutboxRow>;
  readonly refused: ReadonlyArray<RejectedRow>;
  /** The detach put for the server, which may have the photo. */
  readonly detach: OutboxRow | undefined;
}

const tablesOf = (store: NabomDb) => [
  store.photoSlots,
  store.photoIntake,
  store.outbox,
  store.rejected,
  store.photos,
];

const runTx = <A>(effect: Effect.Effect<A, BrowserOperationError>): Promise<A> =>
  runBrowser(
    effect.pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

const putRowEffect = (
  store: NabomDb,
  row: OutboxRow,
): Effect.Effect<OutboxRow, BrowserOperationError> =>
  Effect.gen(function* () {
    const seq = yield* tryPromise(() => store.outbox.add(row));
    return { ...row, seq };
  });

const detachOf = (owner: string, id: string): OutboxRow => ({
  key: uuidv7(),
  owner,
  operation: "photos.detach",
  input: { id, today: todayOf() },
  createdAt: nowMillis(),
});

/**
 * Takes the photo off the device, wherever it is; nothing when the device has none of it to take. `files`: whether the
 * files it was to go up with are deleted or left for `되돌리기`. Call it inside a transaction over `tablesOf(store)`.
 */
const takeOffEffect = (
  store: NabomDb,
  owner: string,
  id: string,
  files: "delete" | "leave",
): Effect.Effect<TakenOff | undefined, BrowserOperationError> =>
  Effect.gen(function* () {
    const [slot, originals, rows, allRefused] = yield* Effect.all(
      [
        tryPromise(() => store.photoSlots.get(id)),
        tryPromise(() => store.photoIntake.where("id").equals(id).count()),
        tryPromise(() => store.outbox.where("owner").equals(owner).sortBy("seq")),
        tryPromise(() => store.rejected.where("owner").equals(owner).toArray()),
      ],
      { concurrency: "unbounded" },
    );
    const attaches = rows.filter((row) => photoIdOf(row) === id);
    const refused = allRefused.filter((row) => photoIdOf(row) === id);
    const held = heldPlaces(store).get(id);
    // a place the store never took is this page's alone; one it took and has no more was taken off by someone
    const onPage = held !== undefined && held.written !== true;
    if (slot === undefined && originals === 0 && !onPage && attaches.length + refused.length === 0)
      return undefined;
    yield* tryPromise(() => store.photoSlots.delete(id));
    yield* tryPromise(() => store.photoIntake.delete(id));
    yield* tryPromise(() => store.outbox.bulkDelete(attaches.map((row) => row.seq)));
    yield* tryPromise(() => store.rejected.bulkDelete(refused.map((row) => row.id)));
    if (files === "delete") yield* tryPromise(() => store.photos.delete(id));
    else {
      const droppedAt = yield* Clock.currentTimeMillis;
      yield* tryPromise(() => store.photos.update(id, { droppedAt }));
    }
    const reached = attaches.some((row) => row.unsent !== true);
    const [last] = [...refused, ...attaches].slice(-1);
    const fallbackOrder = yield* Clock.currentTimeMillis;
    return {
      id,
      order:
        slot?.order ??
        held?.order ??
        (last === undefined ? undefined : placeOfAttach(last)?.order) ??
        fallbackOrder,
      batch: slot?.batch,
      attaches,
      refused,
      detach: reached
        ? yield* putRowEffect(store, { ...detachOf(owner, id), ignoreMissing: true })
        : undefined,
    };
  });

/** What was taken off is drawn no more, all in one moment. */
const drawTaken = (store: NabomDb, owner: string, taken: TakenOff): void => {
  forgetPlaces(store, owner, [taken.id]);
  for (const row of taken.attaches) noteLeft(row);
  if (taken.refused.length > 0) noteCleared(owner, taken.refused);
  if (taken.detach !== undefined) noteWaiting(taken.detach);
  noteDropped({ id: taken.id, owner });
  forgetUploadFailed(taken.id);
  takenOffWay(taken.id);
};

/** `지우기`: nothing of the photo is left on the device. `undefined`: it has gone up or is gone, and nothing was touched. */
export const erasePhoto = (
  owner: string,
  id: string,
  within: number,
): Promise<TakenOff | undefined> =>
  runTx(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      const taken = yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", tablesOf(store), keep),
          () => runTx(takeOffEffect(store, owner, id, "delete")),
        ),
      );
      if (taken !== undefined) drawTaken(store, owner, taken);
      return taken;
    }),
  );

/**
 * `다른 사진 고르기`: the picked photo `next`, with its original, takes the place of `id` in the one transaction that takes
 * `id` off, so there is always one of the two. Gives what was taken off; nothing when there is no `id` to take off, and then nothing
 * was changed.
 */
export const replacePhoto = (
  store: NabomDb,
  owner: string,
  id: string,
  next: PhotoIntakeRow,
  /** The pick `next` is of, for a photo that had no place of its own. */
  batch: string,
  within: number,
): Promise<TakenOff | undefined> =>
  runTx(
    Effect.gen(function* () {
      const kept = yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", tablesOf(store), keep),
          () =>
            runTx(
              Effect.gen(function* () {
                const taken = yield* takeOffEffect(store, owner, id, "delete");
                if (taken === undefined) return undefined;
                const slot: PhotoSlotRow = {
                  id: next.id,
                  day: next.input.day,
                  order: taken.order,
                  original: true,
                  batch: taken.batch ?? batch,
                };
                yield* tryPromise(() => store.photoIntake.add(next));
                yield* tryPromise(() => store.photoSlots.add(slot));
                return { taken, slot };
              }),
            ),
        ),
      );
      if (kept === undefined) return undefined;
      drawTaken(store, owner, kept.taken);
      drawKept(store, owner, [kept.slot]);
      return kept.taken;
    }),
  );

/**
 * `떼기`: the photo is off its day. `taken` is what the device held of it, for `putBack`; none for a photo that had gone
 * up, whose detach is the person's own write (`detach`).
 */
export const detachPhoto = (
  owner: string,
  photo: { readonly id: string; readonly day: string },
  within: number,
): Promise<{ readonly taken: TakenOff | undefined; readonly detach: OutboxRow | undefined }> =>
  runTx(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      const off = yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", tablesOf(store), keep),
          () =>
            runTx(
              Effect.gen(function* () {
                const taken = yield* takeOffEffect(store, owner, photo.id, "leave");
                // a place beside a photo of the day is left over from the pick: the photo itself is the server's
                if (taken !== undefined && taken.attaches.length + taken.refused.length > 0)
                  return { taken, detach: taken.detach };
                return {
                  taken: undefined,
                  detach: yield* putRowEffect(store, {
                    ...detachOf(owner, photo.id),
                    day: photo.day,
                  }),
                };
              }),
            ),
        ),
      );
      if (off.taken === undefined) {
        forgetPlaces(store, owner, [photo.id]);
        takenOffWay(photo.id);
        noteWaiting(off.detach);
      } else drawTaken(store, owner, off.taken);
      return off;
    }),
  );

/** `되돌리기` of a photo that had not gone up: its attach is on the line again, as a new write, with its files. */
export const putBack = (owner: string, taken: TakenOff, within: number): Promise<void> =>
  runTx(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      const { id, refused } = taken;
      const back = yield* tryPromise(() =>
        keepWithin(
          owner,
          within,
          (keep) => store.transaction("rw", tablesOf(store), keep),
          () =>
            runTx(
              Effect.gen(function* () {
                // the detach that was put for it, when it has not gone: another one of the photo is none of this
                const waiting = yield* tryPromise(() =>
                  store.outbox.where("owner").equals(owner).toArray(),
                );
                const undone = waiting.filter(
                  (row) => row.ignoreMissing === true && lineIdOf(row) === id,
                );
                yield* tryPromise(() => store.outbox.bulkDelete(undone.map((row) => row.seq)));
                const photo = yield* tryPromise(() => store.photos.get(id));
                if (photo !== undefined) {
                  const { droppedAt: _, ...files } = photo;
                  yield* tryPromise(() => store.photos.put(files));
                }
                const attaches: OutboxRow[] = [];
                for (const { seq: _, ...row } of taken.attaches) {
                  const createdAt = yield* Clock.currentTimeMillis;
                  attaches.push(yield* putRowEffect(store, { ...row, key: uuidv7(), createdAt }));
                }
                yield* tryPromise(() => store.rejected.bulkPut([...refused]));
                return { attaches, undone, hasFiles: photo !== undefined };
              }),
            ),
        ),
      );
      // a try that was on its way as it was taken off may have failed since: the photo is sent anew
      forgetUploadFailed(id);
      for (const row of back.undone) noteLeft(row);
      if (back.hasFiles) notePicked({ id, owner });
      for (const row of back.attaches) noteWaiting(row);
      for (const row of refused) noteRefused(row);
    }),
  );

/**
 * Before the line is sent: what a build before this one left of photos taken off before they went up is put together as
 * it is now (`mergeDetached`), and the photos that are about to go are counted together.
 */
export const readyLine = (store: NabomDb, owner: string): Promise<void> =>
  runTx(
    Effect.gen(function* () {
      const read = () => store.outbox.where("owner").equals(owner).sortBy("seq");
      let rows: ReadonlyArray<OutboxRow> = yield* tryPromise(read);
      if (rows.length === 0) return;
      if (mergeDetached(rows) !== rows) {
        const before = yield* tryPromise(() =>
          store.transaction("rw", store.outbox, store.photos, () =>
            runTx(
              Effect.gen(function* () {
                const line = yield* tryPromise(read);
                rows = mergeDetached(line);
                const left = new Set(rows.map((row) => row.seq));
                const gone = line.filter((row) => !left.has(row.seq));
                yield* tryPromise(() => store.outbox.bulkDelete(gone.map((row) => row.seq)));
                yield* tryPromise(() =>
                  store.outbox.bulkPut(rows.filter((row) => row.ignoreMissing === true)),
                );
                // the files go with the last attach of their photo
                const going = new Set(rows.map(photoIdOf));
                yield* tryPromise(() =>
                  store.photos.bulkDelete(
                    gone.flatMap((row) => photoIdOf(row) ?? []).filter((id) => !going.has(id)),
                  ),
                );
                return gone;
              }),
            ),
          ),
        );
        for (const row of before) noteLeft(row);
      }
      const files = new Set<string>(
        yield* tryPromise(() => store.photos.where("owner").equals(owner).primaryKeys()),
      );
      for (const row of rows) {
        const place = placeOfAttach(row);
        if (place !== undefined && files.has(place.id) && uploadFailureOf(place.id) === undefined)
          goTogether(place.day, [place.id]);
      }
    }),
  );

/** How long the files of a photo taken off before it went up are left on the device. */
const DROPPED_FOR = Duration.hours(24);
const DROPPED_FOR_MS = Duration.toMillis(DROPPED_FOR);

/** As the app opens: the files that were left for `되돌리기` a day ago or more are deleted. */
export const sweepDropped = (owner: string): Promise<void> =>
  runTx(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      yield* tryPromise(() =>
        store.transaction("rw", store.outbox, store.rejected, store.photos, () =>
          runTx(
            Effect.gen(function* () {
              const [ids, waiting, refused] = yield* Effect.all(
                [
                  tryPromise(() => store.photos.where("owner").equals(owner).primaryKeys()),
                  tryPromise(() => store.outbox.where("owner").equals(owner).toArray()),
                  tryPromise(() => store.rejected.where("owner").equals(owner).toArray()),
                ],
                { concurrency: "unbounded" },
              );
              const named = new Set([...waiting, ...refused].map(photoIdOf));
              // only the files no row names are read: a row holds two JPEGs
              for (const id of ids.filter((each) => !named.has(each))) {
                const droppedAt = (yield* tryPromise(() => store.photos.get(id)))?.droppedAt;
                const now = yield* Clock.currentTimeMillis;
                if (droppedAt !== undefined && now - droppedAt > DROPPED_FOR_MS)
                  yield* tryPromise(() => store.photos.delete(id));
              }
            }),
          ),
        ),
      );
    }),
  );
