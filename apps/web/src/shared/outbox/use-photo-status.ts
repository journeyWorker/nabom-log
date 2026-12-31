/**
 * The hooks the screens read the state of picked photos by (`photo-status.ts` says what it is), and the way to do
 * something with one. What a person does is written and sent by the sync, which is over this folder: it gives its
 * `PhotoActions` here (`PhotoActionsContext`).
 */
import { createContext, useContext, useMemo, useRef, useSyncExternalStore } from "react";
import { useViewer } from "../auth/index.ts";
import type { LocalDate } from "../lib/dates.ts";
import { useOnline } from "../lib/window/index.ts";
import {
  deviceRowsAnswered,
  pickedRowsOf,
  refusedRowsOf,
  usePendingPhotos,
  usePendingRows,
  useRejectedRows,
  waitingRowsOf,
  watchWaitingRows,
} from "./hooks.ts";
import { dropGone, onWork, workOf } from "./photo-batches.ts";
import { photoIdOf, placeOfAttach } from "./photo-line.ts";
import { onUploads, progressOf, uploadFailureOf } from "./photo-progress.ts";
import { holdsOriginal, photoSlotRows, placesOf, usePhotoSlots, usePlaces } from "./photo-slots.ts";
import { useSettlingRows } from "./settling.ts";
import {
  devicePhotosOf,
  failuresOf,
  placesOfDay,
  statusOfPhoto,
  summaryOf,
  type DayPhotoStatus,
  type DevicePhoto,
  type PhotoActions,
  type PhotoFacts,
  type PhotoFailureAt,
  type PhotoStatus,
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

/**
 * `facts`, which read this window as they are asked, as another object each time `told` says another thing: what is made
 * of them is made again then, and not for what `told` does not say.
 */
const useFactsOf = <Facts extends object>(
  subscribe: (listener: () => void) => () => void,
  told: () => unknown,
  facts: Facts,
): Facts => {
  const last = useRef<{ readonly said: unknown; readonly facts: Facts }>(undefined);
  return useSyncExternalStore(
    subscribe,
    () => {
      const said = told();
      if (last.current === undefined || !Object.is(last.current.said, said))
        last.current = { said, facts: { ...facts } };
      return last.current.facts;
    },
    () => facts,
  );
};

const UPLOADS = { failureOf: uploadFailureOf, progressOf };
const WORK = { workOf };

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
  const uploads = useFactsOf(
    onUploads,
    () => sending.map((id) => `${uploadFailureOf(id)?.kind ?? ""}${progressOf(id) ?? ""}`).join(),
    UPLOADS,
  );
  const work = useFactsOf(onWork, () => workOf(date), WORK);
  return useMemo(() => {
    const facts = { ...known, ...uploads, ...work, slots };
    const places = placesOfDay(facts, date);
    return { ready, places, summary: summaryOf(facts, date, places) };
  }, [known, slots, ready, date, uploads, work]);
};

/**
 * What one photo is doing, for a line that is of it alone. `sent` as long as the screens draw the write the server took;
 * after that, and for one another window took off, the device has nothing of it: `gone`. `undefined` until the device has
 * said what it has.
 */
export const usePhotoStatus = ({
  id,
  day,
}: {
  readonly id: string;
  readonly day: LocalDate;
}): PhotoStatus | { readonly kind: "gone" } | undefined => {
  const owner = useViewer().data?.id;
  const known = usePhotoRows();
  const { ready, rows: slots } = usePhotoSlots(owner);
  const taken = useSettlingRows(owner).some((row) => photoIdOf(row) === id);
  const uploads = useFactsOf(
    onUploads,
    () => `${uploadFailureOf(id)?.kind ?? ""}${progressOf(id) ?? ""}`,
    UPLOADS,
  );
  const work = useFactsOf(onWork, () => workOf(day), WORK);
  return useMemo(() => {
    const status = statusOfPhoto({ ...known, ...uploads, ...work, slots }, day, id);
    if (status !== undefined) return status;
    if (taken) return { kind: "sent" };
    return ready && owner !== undefined && deviceRowsAnswered(owner) ? { kind: "gone" } : undefined;
  }, [known, slots, ready, owner, day, id, taken, uploads, work]);
};

/**
 * Counts no more, among the photos that go together, the ones another window took off or dealt with: their rows were on
 * the device and are not any more. Ends with the call it gives back.
 */
export const watchCounted = (owner: string): (() => void) => {
  const seen = new Set<string>();
  const look = (): void => {
    const there = new Set([
      ...[...waitingRowsOf(owner), ...refusedRowsOf(owner)].flatMap((row) => photoIdOf(row) ?? []),
      ...placesOf(owner).map((slot) => slot.id),
    ]);
    for (const id of there) seen.add(id);
    dropGone((id) => seen.has(id) && !there.has(id));
  };
  const stops = [watchWaitingRows(owner, look), photoSlotRows.watch(owner, look)];
  look();
  return () => {
    for (const stop of stops) stop();
  };
};

/**
 * Every day's photos that are being made or sent, wait for the connection or did not get on. `ready`: the device has
 * said which places it holds.
 */
export const useDevicePhotos = (): {
  readonly ready: boolean;
  readonly photos: ReadonlyArray<DevicePhoto>;
} => {
  const owner = useViewer().data?.id;
  const known = usePhotoRows();
  const { ready, rows: slots } = usePhotoSlots(owner);
  const uploads = useFactsOf(
    onUploads,
    () => known.rows.map((row) => uploadFailureOf(photoIdOf(row) ?? "")?.kind ?? "").join(),
    UPLOADS,
  );
  const work = useFactsOf(
    onWork,
    () => known.rows.map((row) => workOf(placeOfAttach(row)?.day ?? "")?.taken.size ?? 0).join(),
    WORK,
  );
  const photos = useMemo(
    () =>
      devicePhotosOf({ ...known, ...uploads, ...work, slots }).filter(
        (each) => each.status.kind !== "sent",
      ),
    [known, slots, uploads, work],
  );
  return { ready, photos };
};

/** Every day's photos that did not get on: what the app bar counts. */
export const usePhotoFailures = (): ReadonlyArray<PhotoFailureAt> => {
  const owner = useViewer().data?.id;
  const known = usePhotoRows();
  const slots = usePlaces(owner);
  const uploads = useFactsOf(
    onUploads,
    () => known.rows.map((row) => uploadFailureOf(photoIdOf(row) ?? "")?.kind ?? "").join(),
    UPLOADS,
  );
  return useMemo(() => failuresOf({ ...known, ...uploads, slots }), [known, slots, uploads]);
};

export const PhotoActionsContext = createContext<PhotoActions | undefined>(undefined);

export const usePhotoActions = (): PhotoActions => {
  const actions = useContext(PhotoActionsContext);
  if (actions === undefined) throw new Error("usePhotoActions needs a SyncProvider");
  return actions;
};
