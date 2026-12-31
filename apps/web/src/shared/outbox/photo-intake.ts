import { Duration, Effect } from "effect";
import { newId, uuidv7 } from "../lib/ids.ts";
import { PhotoUnreadable, reducePhoto } from "../lib/image/index.ts";
import { type BrowserOperationError, tryPromise } from "../runtime/index.ts";
import { reportDeviceWriteFailure, reportPhotoFailure } from "../telemetry/index.ts";
import {
  StoreClosed,
  openStoreOf,
  type NabomDb,
  type PhotoIntakeRow,
  type PhotoSlotFailure,
  type PhotoSlotRow,
} from "./db.ts";
import { enqueueReducedPhoto } from "./outbox.ts";
import { beginMaking, endMaking, workOf } from "./photo-batches.ts";
import { photoIdOf } from "./photo-line.ts";
import {
  current,
  intakeTx,
  inTurnEffect,
  pickRows,
  readPicked,
  reportUnread,
  runTx,
  tx,
  unheldEffect,
  whenLetGo,
  type DateFields,
  type PickedFile,
  type Stage,
} from "./photo-reads.ts";
import { placesToFill, replaceInTurn } from "./photo-replace.ts";
import {
  drawKept,
  drawPlace,
  forgetPlaces,
  givePlace,
  heldPlaces,
  keepPlaces,
  markPlace,
  orderOfPlace,
  placeForOriginal,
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
  /**
   * A photo picked for the place of another could not be read (`PhotoUnreadable`) or kept: the other one stands. Also a
   * photo asked for again that the device still did not keep: its place says so as before, and the press is answered.
   */
  readonly unkept: (error: unknown) => void;
  /** The server may have the photo another took the place of: its detach is on the line. */
  readonly detached: () => void;
}

const READ_TIMEOUT = /*#__PURE__*/ Duration.seconds(40);

const markOriginal = (store: NabomDb, id: string): Effect.Effect<void, BrowserOperationError> =>
  Effect.gen(function* () {
    const slot = yield* tryPromise(() => store.photoSlots.get(id));
    if (slot !== undefined)
      yield* tryPromise(() => store.photoSlots.put({ ...unfailed(slot), original: true }));
  });

const failStorage = (stage: Stage, id: string, cause: unknown) =>
  Effect.gen(function* () {
    reportDeviceWriteFailure("photos.attach", cause);
    yield* tryPromise(() => markPlace(stage.store, stage.owner, id, "storage", stage.within));
  });

/** A file picked now: its read has begun, its place is being written. Keeps the original once both have ended. */
const stagePickedEffect = /*#__PURE__*/ Effect.fnUntraced(function* (
  stage: Stage,
  date: DateFields,
  { id, source, reading, owned }: PickedFile,
  placed: Promise<void>,
) {
  const { store, owner, within, signal } = stage;
  const read = yield* tryPromise(() => reading);
  yield* tryPromise(() => placed);
  if ("error" in read) {
    if (signal.aborted) return undefined;
    reportUnread(read.error, source);
    yield* tryPromise(() => markPlace(store, owner, id, "read", within));
    endMaking(date.day, id, "failed");
    return undefined;
  }
  yield* tryPromise(() => owned);
  if (!current(stage)) return undefined;
  const { file } = read;
  return yield* intakeTx(
    stage,
    Effect.gen(function* () {
      yield* tryPromise(() => store.photoIntake.add({ id, input: { ...date, id }, file }));
      yield* markOriginal(store, id);
    }),
  ).pipe(
    Effect.andThen(() => {
      drawPlace(store, owner, id, (row) => ({ ...row, original: true }));
      return Effect.succeed<string | undefined>(id);
    }),
    Effect.catchTag("BrowserOperationError", ({ cause }) =>
      Effect.gen(function* () {
        if (!current(stage)) return undefined;
        const place = heldPlaces(store).get(id);
        if (place !== undefined) place.original = file;
        yield* failStorage(stage, id, cause);
        endMaking(date.day, id, "failed");
        return undefined;
      }),
    ),
  );
});

/** A photo asked for again, from the original the device or this page still has. */
const stageAgainEffect = /*#__PURE__*/ Effect.fnUntraced(function* (
  stage: Stage,
  date: DateFields,
  id: string,
  owned: Promise<void>,
  unkept: PhotoIntakeHooks["unkept"],
) {
  const { store, owner } = stage;
  yield* tryPromise(() => owned);
  if (!current(stage)) return undefined;
  const place = heldPlaces(store).get(id);
  return yield* intakeTx(
    stage,
    Effect.gen(function* () {
      const kept = (yield* tryPromise(() => store.photoIntake.where("id").equals(id).count())) > 0;
      if (!kept) {
        const original = place?.original;
        if (original === undefined) return false;
        // a row the store took and no longer has was erased, or chosen for again, in another window: it stays gone
        if (
          place?.written === true &&
          (yield* tryPromise(() => store.photoSlots.get(id))) === undefined
        )
          return false;
        yield* tryPromise(() =>
          store.photoIntake.add({ id, input: { ...date, id }, file: original }),
        );
      }
      yield* markOriginal(store, id);
      return true;
    }),
  ).pipe(
    Effect.andThen((found) => {
      // done with meanwhile: another window made it, or the person erased it
      if (!found) {
        forgetPlaces(store, owner, [id]);
        endMaking(date.day, id, "gone");
        return Effect.succeed<string | undefined>(undefined);
      }
      if (place !== undefined) {
        delete place.original;
        delete place.failed;
      }
      drawPlace(store, owner, id, (row) => ({ ...unfailed(row), original: true }));
      return Effect.succeed<string | undefined>(id);
    }),
    Effect.catchTag("BrowserOperationError", ({ cause }) =>
      Effect.gen(function* () {
        if (!current(stage)) return undefined;
        yield* failStorage(stage, id, cause);
        endMaking(date.day, id, "failed");
        unkept(cause);
        return undefined;
      }),
    ),
  );
});

/**
 * Says on the place that the photo could not be made small, and keeps the original beside it when a second try may help.
 * An original whose place the device had not taken gets it here, in the same transaction, so none is let go or left with
 * nothing to say it. False when the original was done with meanwhile.
 */
const failReductionEffect = /*#__PURE__*/ Effect.fnUntraced(function* (
  stage: Stage,
  row: PhotoIntakeRow,
  why: PhotoSlotFailure,
) {
  const { store, owner } = stage;
  const { id } = row;
  const original = why === "other";
  const marked = yield* intakeTx(
    stage,
    Effect.gen(function* () {
      if ((yield* tryPromise(() => store.photoIntake.where("id").equals(id).count())) === 0)
        return undefined;
      const slot = yield* tryPromise(() => store.photoSlots.get(id));
      const failed = { ...(slot ?? placeForOriginal(store, row)), failed: why, original };
      if (!original) yield* tryPromise(() => store.photoIntake.delete(id));
      yield* tryPromise(() => store.photoSlots.put(failed));
      return { failed, given: slot === undefined };
    }),
  );
  if (marked === undefined) {
    forgetPlaces(store, owner, [id]);
    return false;
  }
  if (marked.given) drawKept(store, owner, [marked.failed]);
  else drawPlace(store, owner, id, (slot) => ({ ...slot, failed: why, original }));
  return true;
});

/** When a reduction succeeds, commit the new files and the attach together before forgetting the original. */
const finishEffect = (
  stage: Stage,
  id: string,
  onLine: PhotoIntakeHooks["onLine"],
  /* given for a photo the person asked for again: one the device does not keep is told */
  unkept?: PhotoIntakeHooks["unkept"],
): Effect.Effect<"line" | "failed" | "gone", BrowserOperationError> => {
  const { store, owner, within, signal } = stage;
  return Effect.gen(function* () {
    const row = yield* tryPromise(() => store.photoIntake.get(id));
    if (row === undefined || !current(stage)) return "gone" as const;
    const file = photoBlob(row.file);
    const reduced = yield* tryPromise(() => reducePhoto(file, signal)).pipe(
      Effect.match({
        onSuccess: (value) => ({ ok: true as const, value }),
        onFailure: ({ cause }) => ({ ok: false as const, error: cause }),
      }),
    );
    if (!reduced.ok) {
      if (!current(stage)) return "gone" as const;
      reportPhotoFailure(reduced.error, file);
      const why = reduced.error instanceof PhotoUnreadable ? reduced.error.why : "other";
      return (yield* failReductionEffect(stage, row, why))
        ? ("failed" as const)
        : ("gone" as const);
    }
    if (!current(stage)) return "gone" as const;
    const input = yield* tryPromise(() =>
      enqueueReducedPhoto(
        store,
        owner,
        row,
        reduced.value,
        within,
        heldPlaces(store).get(id)?.order,
      ),
    );
    if (input === undefined) return "gone" as const;
    forgetPlaces(store, owner, [id]);
    onLine(input);
    return "line" as const;
  }).pipe(
    Effect.catchTag("BrowserOperationError", ({ cause }) =>
      Effect.gen(function* () {
        if (!current(stage)) return "gone" as const;
        yield* failStorage(stage, id, cause);
        unkept?.(cause);
        return "failed" as const;
      }),
    ),
  );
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

const prunePlaces = (store: NabomDb, owner: string) =>
  Effect.gen(function* () {
    const [slots, waiting, photos, originals] = yield* Effect.all(
      [
        tryPromise(() => store.photoSlots.toArray()),
        tryPromise(() => store.outbox.where("owner").equals(owner).toArray()),
        tryPromise(() => store.photos.toCollection().primaryKeys()),
        tryPromise(() => store.photoIntake.toCollection().primaryKeys()),
      ],
      { concurrency: "unbounded" },
    );
    const going = new Set<string>(photos);
    for (const row of waiting) {
      const id = photoIdOf(row);
      if (id !== undefined) going.add(id);
    }
    const left = new Set<string>(originals);
    const done = (slot: PhotoSlotRow): boolean =>
      going.has(slot.id) || (slot.original && !left.has(slot.id));
    yield* tryPromise(() => store.photoSlots.bulkDelete(slots.filter(done).map((slot) => slot.id)));
    return slots.filter((slot) => !done(slot));
  });

const markLostSlot = (store: NabomDb, id: string) =>
  Effect.gen(function* () {
    const slot = yield* tryPromise(() => store.photoSlots.get(id));
    if (slot === undefined || slot.original || slot.failed !== undefined) return undefined;
    yield* tryPromise(() => store.photoSlots.put({ ...slot, failed: "read", closed: true }));
    return slot;
  });

/**
 * What a resume finds of the places an earlier launch or a closed window left. A place
 * whose photo is already on its way, or whose original another version of the app took care of, is done with. A place that
 * was never filled, held by no pick, is one the app closed on before it kept the file: it says so. Each row is judged
 * under its own lock, so this waits for no reducer.
 */
const judgePlacesEffect = /*#__PURE__*/ Effect.fnUntraced(function* (stage: Stage, held: string[]) {
  const { store, owner } = stage;
  if (!current(stage)) return;
  // a store that does not answer ends this judging, so the ones waiting their turn are made
  const places = yield* tx(
    stage,
    [store.photoSlots, store.outbox, store.photos, store.photoIntake],
    prunePlaces(store, owner),
  );
  for (const { id, original, failed } of places) {
    if (!current(stage)) return;
    // nothing to judge, and a lock held on it here would make another window's resume pass its original over
    if (original || failed !== undefined || leftToPage(store, id)) continue;
    const lost = yield* unheldEffect(held, id, () =>
      tx(stage, store.photoSlots, markLostSlot(store, id)),
    );
    if (lost === undefined) continue;
    reportPhotoFailure(
      new PhotoUnreadable("the app closed before the picked photo was kept", "other", {
        stage: "resume",
        errorName: "PageClosed",
      }),
    );
  }
});

/** Makes the kept originals small: one with no failure; a failed one waits for the person. */
const resumeEffect = /*#__PURE__*/ Effect.fnUntraced(function* (
  stage: Stage,
  held: string[],
  onLine: PhotoIntakeHooks["onLine"],
) {
  const { store, owner, within } = stage;
  const [originals, slots] = yield* Effect.all(
    [
      tryPromise(() => store.photoIntake.toCollection().primaryKeys()),
      tryPromise(() => store.photoSlots.toArray()),
    ],
    { concurrency: "unbounded" },
  );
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
  yield* Effect.ensuring(
    Effect.gen(function* () {
      for (const id of left) {
        if (!current(stage)) return;
        const how = yield* unheldEffect(held, id, () =>
          Effect.gen(function* () {
            const slot =
              (yield* tryPromise(() => store.photoSlots.get(id))) ??
              (yield* tryPromise(() => givePlace(store, owner, id, within)));
            return slot?.failed === undefined ? yield* finishEffect(stage, id, onLine) : "gone";
          }),
        );
        endMaking(day.get(id) ?? "", id, how ?? "gone");
      }
    }),
    Effect.sync(() => {
      for (const each of counted) endMaking(each.day, each.id, "gone");
    }),
  );
});

const runPick = /*#__PURE__*/ Effect.fnUntraced(function* (
  stage: Stage,
  pick: PhotoPick,
  batch: string,
  olds: ReadonlyArray<string>,
  items: ReadonlyArray<{
    readonly id: string;
    readonly source: File | PhotoRetry;
    readonly owned: Promise<void>;
  }>,
  askedAgain: ReadonlySet<string>,
  say: PhotoReplace["done"],
  { onLine, unkept, detached }: PhotoIntakeHooks,
) {
  const { store, owner, within, signal } = stage;
  const { date, known } = pick;
  const { day } = date;
  const picked = items.flatMap((item) => (item.source instanceof File ? [item.id] : []));
  // the files that take the place of an old photo have no place of their own until they are read; what is left over has
  // one now, behind the orders the others would take if their old photos were gone
  const lead = Math.min(olds.length, picked.length);
  const added = picked.slice(lead);
  const placed =
    added.length === 0
      ? Promise.resolve()
      : keepPlaces(store, owner, day, added, known, within, { batch, lead });
  const until = AbortSignal.any([signal, AbortSignal.timeout(Duration.toMillis(READ_TIMEOUT))]);
  // Start every read now. Each successful read goes straight to IndexedDB before any worker runs.
  const reads: PickedFile[] = [];
  const againItems: Array<{ readonly id: string; readonly owned: Promise<void> }> = [];
  for (const { id, source, owned } of items)
    if (source instanceof File)
      reads.push({ id, source, owned, reading: readPicked(source, until) });
    else againItems.push({ id, owned });
  const swaps = reads.slice(0, lead).flatMap((each, index) => {
    const old = olds[index];
    return old === undefined ? [] : [{ picked: each, old }];
  });
  const atEnd = (each: PickedFile, index: number) =>
    runTx(
      Effect.gen(function* () {
        yield* tryPromise(() => placed);
        const behind = added[0] === undefined ? undefined : orderOfPlace(store, owner, added[0]);
        const order = behind === undefined ? undefined : behind - lead + index;
        return yield* stagePickedEffect(
          stage,
          date,
          each,
          keepPlaces(store, owner, day, [each.id], known, within, { batch, order }),
        );
      }),
    );
  const [first, pickedStaged, againStaged] = yield* Effect.all(
    [
      tryPromise(() => replaceInTurn(stage, date, batch, swaps, atEnd, { say, unkept, detached })),
      Effect.all(
        reads.slice(lead).map((each) => stagePickedEffect(stage, date, each, placed)),
        { concurrency: "unbounded" },
      ),
      Effect.all(
        againItems.map(({ id, owned }) => stageAgainEffect(stage, date, id, owned, unkept)),
        { concurrency: "unbounded" },
      ),
    ],
    { concurrency: "unbounded" },
  );
  if (!current(stage)) return;
  const staged = [
    ...first,
    ...pickedStaged.flatMap((id) => id ?? []),
    ...againStaged.flatMap((id) => id ?? []),
  ];
  if (staged.length === 0) return;
  // A resume takes a row only when no pick holds it, and holds it while it works on it. A row a pick makes is kept only
  // once the pick holds its lock, and the keys are read before the row is claimed, so a free row is one whose pick is
  // gone (its window closed, or the person went on). A retried row existed before its new pick asked for it: a resume
  // that claimed it first ends it, and the retry finds it gone.
  yield* inTurnEffect(stage, () =>
    Effect.gen(function* () {
      for (const id of staged) {
        if (!current(stage)) return;
        const told = askedAgain.has(id) ? unkept : undefined;
        endMaking(day, id, yield* finishEffect(stage, id, onLine, told));
      }
    }),
  ).pipe(
    Effect.catchTag("BrowserOperationError", ({ cause }) => {
      if (current(stage)) reportDeviceWriteFailure("photos.attach", cause);
      return Effect.void;
    }),
  );
});

export function pickPhotoIntake(
  owner: string,
  pick: PhotoPick,
  within: number,
  signal: AbortSignal,
  hooks: PhotoIntakeHooks,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined || signal.aborted) return Promise.resolve();
  const { date, files, replace } = pick;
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
  const askedAgain = new Set(
    files.flatMap((source) => (source instanceof File ? [] : [source.id])),
  );
  beginMaking(day, ids, true);
  return runTx(
    Effect.ensuring(
      runPick(stage, pick, batch, olds, items, askedAgain, say, hooks),
      Effect.sync(() => {
        say("unchanged");
        for (const id of ids) endMaking(day, id, "gone");
        rows.release();
      }),
    ),
  );
}

/* the judging under way on this page */
let judging: Promise<void> | undefined;

/**
 * One judging at a time on a page: two at once would share out the rows a closed window left, and say them apart. With
 * none under way it starts at once.
 */
const judgeInTurn = (stage: Stage, held: string[]): Promise<void> => {
  const run = () => runTx(judgePlacesEffect(stage, held));
  const pass = judging?.then(run) ?? run();
  // failure-policy: the next one only waits for this one, whose failure is met by the resume that asked for it
  const over: Promise<void> = pass
    .catch(() => undefined)
    .then(() => {
      if (judging === over) judging = undefined;
    });
  judging = over;
  return pass;
};

export function resumePhotoIntake(
  owner: string,
  within: number,
  signal: AbortSignal,
  onLine: PhotoIntakeHooks["onLine"],
  /* asked for once rows this resume found held are let go */
  again: () => void,
): Promise<void> {
  const store = openStoreOf(owner);
  if (store === undefined) return Promise.resolve();
  const held: string[] = [];
  const stage: Stage = { store, owner, within, signal };
  return runTx(
    Effect.gen(function* () {
      // judged before the reducer's turn: while another window makes photos small, a lost place must not go on turning
      yield* tryPromise(() => judgeInTurn(stage, held)).pipe(
        Effect.catchTag("BrowserOperationError", (error) => {
          if (error.cause instanceof StoreClosed || !current(stage)) return Effect.fail(error);
          // failure-policy: a silent store's places wait for the next look; the originals are still made small now
          reportDeviceWriteFailure("photos.attach", error.cause);
          return Effect.void;
        }),
      );
      whenLetGo(held.splice(0), signal, again);
      yield* inTurnEffect(stage, () => resumeEffect(stage, held, onLine));
      // the originals found held in the reducer's turn
      whenLetGo(held, signal, again);
    }).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => {
        if (!current(stage)) return Effect.void;
        reportDeviceWriteFailure("photos.attach", cause);
        // the originals found held in the reducer's turn
        whenLetGo(held, signal, again);
        return Effect.void;
      }),
    ),
  );
}
