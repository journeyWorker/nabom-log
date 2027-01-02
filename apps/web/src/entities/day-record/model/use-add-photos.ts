import { useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { onWork, workOf, type PhotoReplace, type PhotoSlotRow } from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";

export interface AddPhotos {
  /** Photos picked for the day that are being made smaller on this device right now: while there are, the chooser waits. */
  readonly reducing: number;
  /** Of the photos of the last pick: how many are done (made smaller and kept) and how many were picked, for `2/3`. */
  readonly done: number;
  readonly total: number;
  /**
   * Places that are not of the last pick: they stood on the day when it began (an earlier pick's, or one being made
   * again after a restart) and it did not ask for them again.
   */
  readonly earlier: ReadonlySet<string>;
  /**
   * The files of the chooser, read in this event. `replace`: `다른 사진 고르기`, the first of them takes that photo's
   * place. Gives back the ids the photos have from here on, in the order of the files.
   */
  readonly pick: (files: ReadonlyArray<File>, replace?: PhotoReplace) => ReadonlyArray<string>;
  readonly pickerRef: RefObject<HTMLButtonElement | null>;
}

const NO_PLACES: ReadonlyArray<PhotoSlotRow> = [];

/**
 * Adding photos to a day. How far they are is the day's (`photo-batches.ts`), so each screen of it says the same and a pick
 * goes on when its screen is left. `standing`: the places on the day now, for a screen that draws them.
 */
export const useAddPhotos = (
  date: LocalDate,
  standing: ReadonlyArray<PhotoSlotRow> = NO_PLACES,
): AddPhotos => {
  const { pickPhotos } = useSync();
  const pickerRef = useRef<HTMLButtonElement>(null);
  const work = useSyncExternalStore(
    onWork,
    () => workOf(date),
    () => undefined,
  );
  const picked = work?.picked;
  const earlier = useMemo(
    () => new Set(standing.map((place) => place.id).filter((id) => picked?.has(id) !== true)),
    [standing, picked],
  );
  /* of the pick alone: the day's own count has what is made again after a restart in it too */
  const total = picked?.size ?? 0;
  const reducing = [...(work?.making ?? [])].filter((id) => picked?.has(id)).length;
  return {
    reducing,
    done: total - reducing,
    total,
    earlier,
    pick: (files, replace) => (files.length > 0 ? pickPhotos(date, files, replace) : []),
    pickerRef,
  };
};
