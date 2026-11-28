import { useState } from "react";
import { useRecordActions } from "./use-record-actions.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { reducePhoto } from "~/shared/lib/image.ts";

export interface AddPhotos {
  /** Photos being made smaller on this device right now: each is a place in the row that is waiting. */
  readonly reducing: number;
  /** Photos of the last pick that could not be made smaller (the others went on). */
  readonly failed: number;
  readonly dismissFailed: () => void;
  readonly pick: (files: ReadonlyArray<File>) => void;
}

/**
 * The photos a person picks, one after another in the order picked: each is made smaller on the device (two JPEGs, no
 * metadata), kept there under the person's name and queued onto the day; the outbox uploads it and attaches it. A
 * photo that cannot be made smaller is counted and the rest go on. A day that has not come has no place to pick from.
 */
export const useAddPhotos = (date: LocalDate): AddPhotos => {
  const actions = useRecordActions();
  const [reducing, setReducing] = useState(0);
  const [failed, setFailed] = useState(0);

  const pick = (picked: ReadonlyArray<File>): void => {
    if (picked.length === 0) return;
    setFailed(0);
    setReducing((count) => count + picked.length);
    void (async () => {
      for (const file of picked) {
        try {
          await actions.addPhoto(date, await reducePhoto(file));
        } catch {
          setFailed((count) => count + 1);
        }
        setReducing((count) => count - 1);
      }
    })();
  };

  return { reducing, failed, dismissFailed: () => setFailed(0), pick };
};
