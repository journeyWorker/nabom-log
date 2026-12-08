import { useEffect, useRef, useState, type RefObject } from "react";
import { readPickedPhoto, type PickedPhoto } from "./read-picked-photo.ts";
import { useRecordActions } from "./use-record-actions.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import {
  PhotoUnreadable,
  reducePhoto,
  type ReducedPhoto,
  type UnreadableWhy,
} from "~/shared/lib/image/index.ts";
import { holdWhile } from "~/shared/pwa/index.ts";
import { reportPhotoFailure } from "~/shared/telemetry/index.ts";

type FailedWhy = UnreadableWhy | "storage" | "read";

/** Keep the bytes for a retry, never a stale file from the picker. */
type Failed =
  | { readonly why: "read" | "format" | "size" }
  | { readonly file: Blob; readonly why: "storage" | "other" };

export interface AddPhotos {
  /** Photos being made smaller on this device right now: each is a place in the row that is waiting. */
  readonly reducing: number;
  /** Of the photos of the last pick: how many are done (made smaller and kept) and how many were picked, for `2/3`. */
  readonly done: number;
  readonly total: number;
  /** Queued photo IDs, so the surface where they were picked can offer a retry. */
  readonly ids: ReadonlyArray<string>;
  /** Photos of the last pick that did not make it into the outbox (the others went on). */
  readonly failed: number;
  readonly why: FailedWhy | undefined;
  readonly dismissFailed: () => void;
  /**
   * Retry the photos whose bytes are available, or reopen the chooser when the files could not be read.
   * A photo that cannot be opened or is too large needs a different file instead.
   */
  readonly retry: (() => void) | undefined;
  readonly pick: (files: ReadonlyArray<File>) => void;
  readonly pickerRef: RefObject<HTMLButtonElement | null>;
}

/** If the picker lost a file, a fresh selection is needed before it can be tried again. */
const whyOf = (failed: ReadonlyArray<Failed>): FailedWhy | undefined => {
  const [first] = failed;
  if (first === undefined) return undefined;
  if (failed.some((each) => each.why === "read")) return "read";
  if (failed.every((each) => each.why === first.why)) return first.why;
  if (failed.some((each) => each.why === "format")) return "format";
  if (failed.some((each) => each.why === "size")) return "size";
  return "storage";
};

/** What the picks on one day have come to. It belongs to that day: another day starts with none. */
interface Work {
  readonly date: LocalDate;
  readonly reducing: number;
  readonly done: number;
  readonly total: number;
  readonly ids: ReadonlyArray<string>;
  readonly failed: ReadonlyArray<Failed>;
}

const noWork = (date: LocalDate): Work => ({
  date,
  reducing: 0,
  done: 0,
  total: 0,
  ids: [],
  failed: [],
});

/**
 * Read every selected file immediately, reduce one at a time, and keep the accepted photos together so they can
 * upload in parallel. A reduction failure is shown without stopping the rest of the selection.
 * Leaving the day abandons any selection not yet queued; photos already kept stay with the day they belong to.
 * While photos are being made smaller the app is not drawn again for an update (`in-flight.ts`).
 */
export const useAddPhotos = (date: LocalDate): AddPhotos => {
  const actions = useRecordActions();
  const [held, setHeld] = useState<Work>(() => noWork(date));
  // the day is read from here: the state of another day is none at this render, not one render later
  const work = held.date === date ? held : noWork(date);
  const scope = useRef<AbortController | null>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);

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

  const process = (pending: Array<Blob | Promise<PickedPhoto>>, signal: AbortSignal): void => {
    const count = pending.length;
    void pending.reverse();
    setHeld((now) => {
      const at = now.date === date ? now : noWork(date);
      const finished = at.total === at.done;
      return {
        ...at,
        failed: [],
        reducing: at.reducing + count,
        done: finished ? 0 : at.done,
        total: (finished ? 0 : at.total) + count,
      };
    });
    void holdWhile(
      (async () => {
        const prepared: Array<{ file: Blob; reduced: ReducedPhoto }> = [];
        for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
          if (signal.aborted) return;
          const photo = await next;
          if (signal.aborted) return;
          let failure: Failed | undefined;
          if (photo instanceof Blob) {
            try {
              prepared.push({ file: photo, reduced: await reducePhoto(photo, signal) });
            } catch (error) {
              if (signal.aborted) return;
              reportPhotoFailure(error, photo);
              const why = error instanceof PhotoUnreadable ? error.why : "other";
              failure = why === "other" ? { file: photo, why } : { why };
            }
          } else {
            reportPhotoFailure(photo.error, photo.source);
            failure = { why: "read" };
          }
          if (signal.aborted) return;
          change(date, (now) => ({
            ...now,
            failed: failure === undefined ? now.failed : [...now.failed, failure],
            reducing: now.reducing - (failure === undefined ? 0 : 1),
            done: now.done + (failure === undefined ? 0 : 1),
          }));
        }
        if (signal.aborted || prepared.length === 0) return;
        const ids = await actions.addPhotos(
          date,
          prepared.map(({ reduced }) => reduced),
        );
        if (signal.aborted) return;
        change(date, (now) => ({
          ...now,
          ids: ids === undefined ? now.ids : [...now.ids, ...ids],
          failed:
            ids === undefined
              ? [...now.failed, ...prepared.map(({ file }) => ({ file, why: "storage" as const }))]
              : now.failed,
          reducing: now.reducing - prepared.length,
          done: now.done + prepared.length,
        }));
      })(),
    );
  };

  const pick = (picked: ReadonlyArray<File>): void => {
    const signal = scope.current?.signal;
    if (picked.length === 0 || signal === undefined || signal.aborted) return;
    // Start every provider read before waiting on any worker or storage write.
    const reading = AbortSignal.any([signal, AbortSignal.timeout(40_000)]);
    process(
      picked.map((file) => readPickedPhoto(file, reading)),
      signal,
    );
  };

  const why = whyOf(work.failed);
  return {
    reducing: work.reducing,
    done: work.done,
    total: work.total,
    ids: work.ids,
    failed: work.failed.length,
    why,
    dismissFailed: () => change(date, (now) => ({ ...now, failed: [] })),
    retry:
      why === "read"
        ? () => pickerRef.current?.click()
        : why === "other" || why === "storage"
          ? () => {
              const signal = scope.current?.signal;
              if (signal === undefined || signal.aborted) return;
              const ready = work.failed.flatMap((each) => ("file" in each ? [each.file] : []));
              process(ready, signal);
            }
          : undefined,
    pick,
    pickerRef,
  };
};
