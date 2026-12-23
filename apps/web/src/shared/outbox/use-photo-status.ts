/**
 * The hooks the screens read the state of picked photos by (`photo-status.ts` says what it is), and the way to do
 * something with one. What a person does is written and sent by the sync, which is over this folder: it gives its
 * `PhotoActions` here (`PhotoActionsContext`).
 */
import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { useViewer } from "../auth/index.ts";
import type { LocalDate } from "../lib/dates.ts";
import { useOnline } from "../lib/window/index.ts";
import {
  pickedRowsOf,
  refusedRowsOf,
  usePendingPhotos,
  usePendingRows,
  useRejectedRows,
  waitingRowsOf,
} from "./hooks.ts";
import { onWork, workOf } from "./photo-batches.ts";
import { photoIdOf, placeOfAttach } from "./photo-line.ts";
import { onUploads, progressOf, uploadFailureOf } from "./photo-progress.ts";
import { holdsOriginal, placesOf, usePhotoSlots, usePlaces } from "./photo-slots.ts";
import {
  failuresOf,
  placesOfDay,
  summaryOf,
  type DayPhotoStatus,
  type PhotoActions,
  type PhotoFacts,
  type PhotoFailureAt,
} from "./photo-status.ts";

/** What this window knows of the photos that are on their way, which no row of the device says. */
const here = (
  owner: string | undefined,
): Omit<PhotoFacts, "rows" | "files" | "refused" | "slots" | "online"> => ({
  failureOf: uploadFailureOf,
  progressOf,
  holdsOriginal: (id) => owner !== undefined && holdsOriginal(owner, id),
  workOf,
});

/** What is known of the photos of `owner` now, outside a screen. */
export const photoFactsOf = (owner: string): PhotoFacts => ({
  ...here(owner),
  rows: waitingRowsOf(owner),
  files: new Set(pickedRowsOf(owner).map((photo) => photo.id)),
  refused: refusedRowsOf(owner),
  slots: placesOf(owner),
  online: navigator.onLine,
});

const usePhotoRows = () => {
  const owner = useViewer().data?.id;
  const rows = usePendingRows(owner);
  const refused = useRejectedRows(owner);
  const picked = usePendingPhotos(owner);
  const online = useOnline();
  return useMemo(
    () => ({
      ...here(owner),
      rows,
      refused,
      files: new Set(picked.map((photo) => photo.id)),
      online,
    }),
    [owner, rows, refused, picked, online],
  );
};

/** What stands of the photos of `date`, and the one thing its status cell says. */
export const useDayPhotoStatus = (date: LocalDate): DayPhotoStatus => {
  const owner = useViewer().data?.id;
  const known = usePhotoRows();
  const { ready, rows: slots } = usePhotoSlots(owner);
  const sending = useMemo(
    () =>
      known.rows.flatMap((row) => (placeOfAttach(row)?.day === date ? (photoIdOf(row) ?? []) : [])),
    [known, date],
  );
  /* a day is drawn again for its own photos only, and for each whole percent of them */
  const moved = useSyncExternalStore(
    onUploads,
    () => sending.map((id) => `${uploadFailureOf(id)?.kind ?? ""}${progressOf(id) ?? ""}`).join(),
    () => "",
  );
  const work = useSyncExternalStore(
    onWork,
    () => workOf(date),
    () => undefined,
  );
  return useMemo(() => {
    const facts = { ...known, slots };
    const places = placesOfDay(facts, date);
    return { ready, places, summary: summaryOf(facts, date, places) };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `moved` and `work` are what the facts read of this window
  }, [known, slots, ready, date, moved, work]);
};

/** Every day's photos that did not get on: what the app bar counts. */
export const usePhotoFailures = (): ReadonlyArray<PhotoFailureAt> => {
  const owner = useViewer().data?.id;
  const known = usePhotoRows();
  const slots = usePlaces(owner);
  const failing = useSyncExternalStore(
    onUploads,
    () => known.rows.map((row) => uploadFailureOf(photoIdOf(row) ?? "")?.kind ?? "").join(),
    () => "",
  );
  return useMemo(
    () => failuresOf({ ...known, slots }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `failing` is what the facts read of this window
    [known, slots, failing],
  );
};

export const PhotoActionsContext = createContext<PhotoActions | undefined>(undefined);

export const usePhotoActions = (): PhotoActions => {
  const actions = useContext(PhotoActionsContext);
  if (actions === undefined) throw new Error("usePhotoActions needs a SyncProvider");
  return actions;
};
