import type { QueryKey } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { Duration, Effect } from "effect";
import { useMemo, useRef } from "react";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { reportHandled, STORE_GONE } from "../telemetry/index.ts";
import { deviceStore, type OutboxRow, type PhotoMeta, type RejectedRow } from "./db.ts";
import { textOfWrite } from "./drafts.ts";
import { lineIdOf, mergeDetached, photoIdOf } from "./photo-line.ts";
import { photoBlob } from "./photos.ts";
import { useSettlingRows } from "./settling.ts";
import { useHidden } from "./visibility.ts";
import { photoSlotRows } from "./photo-slots.ts";
import { useWatchedRows, watchedRows } from "./watched.ts";

/* what the screens draw of the device's store is kept in memory (`watched.ts`): a screen opened while a write waits draws it at once */
const waiting = watchedRows<OutboxRow>((owner) =>
  deviceStore(owner)
    .outbox.where("owner")
    .equals(owner)
    .sortBy("seq")
    .then((rows) => [...mergeDetached(rows)]),
);
const refused = watchedRows<RejectedRow>((owner) =>
  deviceStore(owner).rejected.where("owner").equals(owner).toArray(),
);
/* the photos are listed by their ids (made in the order they were picked), never by their rows: a row holds two JPEGs, and the list is read again at every change of the table. Files no attach names were left by a photo taken off before it went up (`droppedAt`), and are no photo that waits */
const picked = watchedRows<PhotoMeta>((owner) => {
  const store = deviceStore(owner);
  return store
    .transaction("r", store.photos, store.outbox, store.rejected, () =>
      Promise.all([
        store.photos.where("owner").equals(owner).primaryKeys(),
        store.outbox.where("owner").equals(owner).toArray(),
        store.rejected.where("owner").equals(owner).toArray(),
      ]),
    )
    .then(([ids, ...named]) => {
      const attached = new Set(named.flat().map(photoIdOf));
      return ids
        .map(String)
        .filter((id) => attached.has(id))
        .sort()
        .map((id) => ({ id, owner }));
    });
});

/** How long the first screen waits for the store's rows: a store that holds on to its answer (another connection has it) is left to the screens, which draw without the rows until it answers. */
const WARM_WAIT = Duration.seconds(3);

/** Reads what the first screen draws from the device's store, before the screen is drawn (the shell's route asks). It ends within `WARM_WAIT` whatever the store does. */
export const warmDeviceRows = (owner: string): Promise<void> =>
  runBrowser(
    Effect.all(
      [
        tryPromise(() => waiting.warm(owner)),
        tryPromise(() => refused.warm(owner)),
        tryPromise(() => picked.warm(owner)),
        tryPromise(() => photoSlotRows.warm(owner)),
      ],
      { concurrency: "unbounded" },
    ).pipe(
      Effect.asVoid,
      Effect.timeoutOption(WARM_WAIT),
      Effect.asVoid,
      Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause)),
    ),
  );

/** What the screens kept of the device's store is let go: the store is gone (a sign-out, the server's 403) or is another person's. */
export const forgetWatchedRows = (): void => {
  waiting.forget();
  refused.forget();
  picked.forget();
  photoSlotRows.forget();
};

/** The writes waiting to go as far as the screens hold them now, without asking the store. */
export const waitingRowsOf = (owner: string): ReadonlyArray<OutboxRow> => waiting.rowsOf(owner);

/** The writes the server refused as far as the screens hold them now. */
export const refusedRowsOf = (owner: string): ReadonlyArray<RejectedRow> => refused.rowsOf(owner);

/** The photos whose files wait on the device as far as the screens hold them now. */
export const pickedRowsOf = (owner: string): ReadonlyArray<PhotoMeta> => picked.rowsOf(owner);

/** The store has said what waits, what was refused and which photos wait: a write in none of them is not on the device. */
export const deviceRowsAnswered = (owner: string): boolean =>
  waiting.answered(owner) && refused.answered(owner) && picked.answered(owner);

/** `listener` is told as the writes that wait change, by this window or another. Returns the way to stop. */
export const watchWaitingRows = (owner: string, listener: () => void): (() => void) =>
  waiting.watch(owner, listener);

/** A write was put on the device: the screens that draw the waiting writes draw it now, not when the store has been asked again. */
export const noteWaiting = (row: OutboxRow): void =>
  waiting.change(row.owner, (rows) =>
    rows.some((each) => each.key === row.key) ? rows : [...rows, row],
  );

/**
 * A picked photo's files were put on the device with its write: told in the same moment as the write, so the tile that
 * appears is drawn from the device and never asks the server for a photo it does not have.
 */
export const notePicked = ({ id, owner }: PhotoMeta): void =>
  picked.change(owner, (rows) =>
    rows.some((each) => each.id === id) ? rows : [...rows, { id, owner }],
  );

/** A photo's files are waited for by no write any more: the photo was taken off its day. */
export const noteDropped = ({ id, owner }: PhotoMeta): void =>
  picked.change(owner, (rows) => rows.filter((each) => each.id !== id));

/** The server refused a write: it is drawn among the refused ones in the moment it stops being drawn as waiting. */
export const noteRefused = (row: RejectedRow): void =>
  refused.change(row.owner, (rows) =>
    rows.some((each) => each.id === row.id) ? rows : [...rows, row],
  );

/** The person cleared these refused writes, or sent them again. */
export const noteCleared = (owner: string, cleared: ReadonlyArray<RejectedRow>): void => {
  const ids = new Set(cleared.map((row) => row.id));
  refused.change(owner, (rows) => rows.filter((each) => !ids.has(each.id)));
};

/** A write left the device (the server has it, or refused it): the screens stop drawing it as waiting now. */
export const noteLeft = (row: OutboxRow): void =>
  waiting.change(row.owner, (rows) => rows.filter((each) => each.key !== row.key));

/**
 * How many records the writes are: the text of one field written again and again is one record (a row that is being sent
 * and the newer one behind it are the same line of the same day), every other write is one. A detach that is for the
 * server alone is not among the records the screens say (`countLeftOnDevice` counts it: it would be lost with the store).
 */
export const recordsOf = (
  rows: ReadonlyArray<Pick<OutboxRow, "key" | "operation" | "input" | "ignoreMissing">>,
): number =>
  new Set(
    rows.filter((row) => row.ignoreMissing !== true).map((row) => textOfWrite(row)?.key ?? row.key),
  ).size;

/** The signed-in person's writes that have not gone yet, oldest first. */
export const usePendingRows = (owner: string | undefined): ReadonlyArray<OutboxRow> =>
  useWatchedRows(waiting, owner);

export const useRejectedRows = (owner: string | undefined): ReadonlyArray<RejectedRow> =>
  useWatchedRows(refused, owner);

/**
 * What the screen draws on top of the server's answer: writes waiting to go, and writes the server applied that the
 * answers it draws on (`reads`, their query keys) do not all have yet (`useSettlingRows`). A write that is both (the
 * device lets go of it a moment before the settling holds it) is drawn once.
 */
export const useShownWrites = (
  owner: string | undefined,
  reads: ReadonlyArray<QueryKey>,
): ReadonlyArray<OutboxRow> => {
  const pending = usePendingRows(owner);
  const settling = useSettlingRows(owner, reads);
  return useMemo(() => {
    const waits = new Set(pending.map((row) => row.key));
    return [...settling.filter((row) => !waits.has(row.key)), ...pending];
  }, [settling, pending]);
};

/** The photos this person picked that are still on the device, waiting to go, oldest first: which they are, not their files (`usePendingPhotoUrl`). */
export const usePendingPhotos = (owner: string | undefined): ReadonlyArray<PhotoMeta> =>
  useWatchedRows(picked, owner);

export type RecordLists =
  | { readonly status: "loading" }
  | { readonly status: "unreadable" }
  | {
      readonly status: "ready";
      /** Waiting to go, in the order they go. */
      readonly pending: ReadonlyArray<OutboxRow>;
      /** Refused by the server, the latest refusal first. */
      readonly rejected: ReadonlyArray<RejectedRow>;
      /** The thumbnails of the photos waiting, by photo id (a small picture on the line). */
      readonly thumbnails: ReadonlyMap<string, Blob>;
    };

/**
 * Everything of one person's the list of records shows, in one read transaction: three reads of their own could see the
 * outbox before a refused write moved and the refused ones after it, a list with the same record twice or in neither.
 */
const readLists = (owner: string) => {
  const store = deviceStore(owner);
  return store.transaction("r", store.outbox, store.rejected, store.photos, () =>
    Promise.all([
      store.outbox.where("owner").equals(owner).sortBy("seq"),
      store.rejected.where("owner").equals(owner).toArray(),
      store.photos.where("owner").equals(owner).toArray(),
    ]),
  );
};

/**
 * How many records this person would lose with the store. Count each photo once whether it still has original bytes
 * or is ready to attach. A detach for the server alone counts too: its photo was taken off here and the server may still
 * have it, so without the row it is back at the next sign-in. Not one whose photo is put on the line again behind it (a
 * build before this one left such a pair): that attach is the photo's one record. Drafts are not records.
 */
export const countLeftOnDevice = (owner: string): Promise<number> =>
  runBrowser(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      const [pending, rejected, originals] = yield* tryPromise(() =>
        store.transaction("r", store.outbox, store.rejected, store.photoIntake, () =>
          Promise.all([
            store.outbox.where("owner").equals(owner).sortBy("seq"),
            store.rejected.where("owner").equals(owner).count(),
            store.photoIntake.count(),
          ]),
        ),
      );
      const line = mergeDetached(pending);
      const putAgain = new Set(line.map(photoIdOf));
      const forServer = line.filter(
        (row) => row.ignoreMissing === true && !putAgain.has(lineIdOf(row)),
      ).length;
      return recordsOf(line) + forServer + rejected + originals;
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );

/**
 * Everything of this person's the list of records shows, read in one step so the list never shows half of it. The
 * device's store not answering is a state of its own, `unreadable` (`attempt` asks again), not an empty list. A window
 * that is behind another reads nothing and keeps what it drew; it reads as it comes to the front (`visibility.ts`).
 */
export const useRecordLists = (owner: string | undefined, attempt: number): RecordLists => {
  const hidden = useHidden();
  const drawn = useRef<RecordLists>({ status: "loading" });
  return useLiveQuery(
    (): RecordLists | Promise<RecordLists> => {
      if (hidden) return drawn.current;
      if (owner === undefined) return { status: "loading" };
      try {
        return readLists(owner).then(
          ([pending, rejected, photos]): RecordLists => {
            /* newest first in the order the device put them, not by its clock (which can be put back) */
            rejected.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
            drawn.current = {
              status: "ready",
              pending: mergeDetached(pending).filter((row) => row.ignoreMissing !== true),
              rejected,
              thumbnails: new Map(photos.map(({ id, thumbnail }) => [id, photoBlob(thumbnail)])),
            };
            return drawn.current;
          },
          (error: unknown): RecordLists => {
            reportHandled("device-read", error, STORE_GONE);
            drawn.current = { status: "unreadable" };
            return drawn.current;
          },
        );
      } catch (error) {
        reportHandled("device-read", error, STORE_GONE);
        drawn.current = { status: "unreadable" };
        return drawn.current;
      }
    },
    [owner, attempt, hidden],
    { status: "loading" },
  );
};
