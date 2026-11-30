import { useEffect, useRef, useState } from "react";
import { useRecordActions } from "./use-record-actions.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { PhotoUnreadable, reducePhoto, type UnreadableWhy } from "~/shared/lib/image/index.ts";
import { holdWhile } from "~/shared/pwa/index.ts";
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
  /** Why the failed ones could not be: the reason they have in common, else the one a second try would not change (`whyOf`). */
  readonly why: UnreadableWhy | undefined;
  readonly dismissFailed: () => void;
  /**
   * The photos that failed are made smaller again, as they were picked. There is none when a second try would end the same
   * (a photo this device cannot open, one too large for it): it is only for what went wrong on the way (`other`).
   */
  readonly retry: (() => void) | undefined;
  readonly pick: (files: ReadonlyArray<File>) => void;
}

/** The reason the failed ones have in common; for different ones, the one that no second try changes (`other` is only for photos that all failed on the way). */
const whyOf = (failed: ReadonlyArray<Failed>): UnreadableWhy | undefined => {
  const [first] = failed;
  if (first === undefined) return undefined;
  if (failed.every((each) => each.why === first.why)) return first.why;
  return failed.some((each) => each.why === "format") ? "format" : "size";
};

/** What the picks on one day have come to. It belongs to that day: another day starts with none. */
interface Work {
  readonly date: LocalDate;
  readonly reducing: number;
  readonly done: number;
  readonly total: number;
  readonly failed: ReadonlyArray<Failed>;
}

const noWork = (date: LocalDate): Work => ({ date, reducing: 0, done: 0, total: 0, failed: [] });

/**
 * The photos a person picks, one after another in the order picked: each is made smaller on the device (two JPEGs, no
 * metadata), kept there under the person's name and queued onto the day; the outbox uploads it and attaches it. A
 * photo that cannot be made smaller is kept with its reason and the rest go on; the person can try them again
 * (`retry`) when the reason is one a second try may change. A day that has not come has no place to pick from.
 *
 * What is picked belongs to the day it was picked on. When the day changes, or the screen is closed, the photos that are
 * still being made smaller are given up (the worker is ended), the places and the failures of that day are gone, and a
 * `retry` on another day makes only that day's photos again. A photo that was already kept goes up as it was queued.
 * While photos are being made smaller the app is not drawn again for an update (`in-flight.ts`).
 */
export const useAddPhotos = (date: LocalDate): AddPhotos => {
  const actions = useRecordActions();
  const [held, setHeld] = useState<Work>(() => noWork(date));
  // the day is read from here: the state of another day is none at this render, not one render later
  const work = held.date === date ? held : noWork(date);
  const scope = useRef<AbortController | null>(null);

  useEffect(() => {
    const own = new AbortController();
    scope.current = own;
    return () => {
      own.abort();
      setHeld((now) => (now.date === date ? noWork(date) : now));
    };
  }, [date]);

  /** Changes what this day has come to; a day that is no longer the one shown is not touched. */
  const change = (day: LocalDate, next: (now: Work) => Work): void =>
    setHeld((now) => (now.date === day ? next(now) : now));

  const pick = (picked: ReadonlyArray<File>): void => {
    const own = scope.current;
    if (picked.length === 0 || own === null) return;
    const { signal } = own;
    setHeld((now) => {
      const at = now.date === date ? now : noWork(date);
      const finished = at.total === at.done;
      return {
        ...at,
        failed: [],
        reducing: at.reducing + picked.length,
        done: finished ? 0 : at.done,
        total: (finished ? 0 : at.total) + picked.length,
      };
    });
    void holdWhile(
      (async () => {
        for (const file of picked) {
          if (signal.aborted) return;
          let failure: Failed | undefined;
          try {
            await actions.addPhoto(date, await reducePhoto(file, signal));
          } catch (error) {
            // given up because the person went on: not a failure to tell of
            if (!signal.aborted) {
              reportPhotoFailure(error);
              // the photo is kept with why it failed; the others go on
              failure = { file, why: error instanceof PhotoUnreadable ? error.why : "other" };
            }
          }
          if (signal.aborted) return;
          change(date, (now) => ({
            ...now,
            failed: failure === undefined ? now.failed : [...now.failed, failure],
            reducing: now.reducing - 1,
            done: now.done + 1,
          }));
        }
      })(),
    );
  };

  const why = whyOf(work.failed);
  return {
    reducing: work.reducing,
    done: work.done,
    total: work.total,
    failed: work.failed.length,
    why,
    dismissFailed: () => change(date, (now) => ({ ...now, failed: [] })),
    retry: why === "other" ? () => pick(work.failed.map((each) => each.file)) : undefined,
    pick,
  };
};
