import { useState } from "react";
import { useRecordActions } from "./use-record-actions.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { PhotoUnreadable, reducePhoto, type UnreadableWhy } from "~/shared/lib/image/index.ts";
import { reportPhotoFailure } from "~/shared/telemetry/index.ts";

/** A photo that could not be made smaller, with the file (to try it again) and why. */
interface Failed {
  readonly file: File;
  readonly why: UnreadableWhy;
}

export interface AddPhotos {
  /** Photos being made smaller on this device right now: each is a place in the row that is waiting. */
  readonly reducing: number;
  /** Of the photos of the last pick: how many are done (made smaller and kept) and how many were picked, for `2/3`. */
  readonly done: number;
  readonly total: number;
  /** Photos of the last pick that could not be made smaller (the others went on). */
  readonly failed: number;
  /** Why the failed ones could not be: the reason they have in common, else `other`. */
  readonly why: UnreadableWhy | undefined;
  readonly dismissFailed: () => void;
  /** The photos that failed are made smaller again, as they were picked. */
  readonly retry: () => void;
  readonly pick: (files: ReadonlyArray<File>) => void;
}

const whyOf = (failed: ReadonlyArray<Failed>): UnreadableWhy | undefined => {
  const [first] = failed;
  if (first === undefined) return undefined;
  return failed.every((each) => each.why === first.why) ? first.why : "other";
};

/**
 * The photos a person picks, one after another in the order picked: each is made smaller on the device (two JPEGs, no
 * metadata), kept there under the person's name and queued onto the day; the outbox uploads it and attaches it. A
 * photo that cannot be made smaller is kept with its reason and the rest go on; the person can try them again
 * (`retry`). A day that has not come has no place to pick from.
 */
export const useAddPhotos = (date: LocalDate): AddPhotos => {
  const actions = useRecordActions();
  const [reducing, setReducing] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [failed, setFailed] = useState<ReadonlyArray<Failed>>([]);

  const pick = (picked: ReadonlyArray<File>): void => {
    if (picked.length === 0) return;
    setFailed([]);
    setReducing((count) => count + picked.length);
    setProgress((now) => ({
      done: now.total === now.done ? 0 : now.done,
      total: (now.total === now.done ? 0 : now.total) + picked.length,
    }));
    void (async () => {
      for (const file of picked) {
        try {
          await actions.addPhoto(date, await reducePhoto(file));
        } catch (error) {
          reportPhotoFailure(error);
          // the photo is kept with why it failed; the others go on
          const why = error instanceof PhotoUnreadable ? error.why : "other";
          setFailed((now) => [...now, { file, why }]);
        }
        setReducing((count) => count - 1);
        setProgress((now) => ({ ...now, done: now.done + 1 }));
      }
    })();
  };

  return {
    reducing,
    done: progress.done,
    total: progress.total,
    failed: failed.length,
    why: whyOf(failed),
    dismissFailed: () => setFailed([]),
    retry: () => pick(failed.map((each) => each.file)),
    pick,
  };
};
