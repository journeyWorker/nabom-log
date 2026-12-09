import { useEffect, useRef, useState, type RefObject } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { PhotoIntakeFailure as Failed, PhotoRetry } from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";

type FailedWhy = Failed["why"];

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

/** Only the presentation belongs to the current day; accepted files keep running in account sync. */
export const useAddPhotos = (date: LocalDate): AddPhotos => {
  const { pickPhotos } = useSync();
  const [held, setHeld] = useState<Work>(() => noWork(date));
  // the day is read from here: the state of another day is none at this render, not one render later
  const work = held.date === date ? held : noWork(date);
  const visible = useRef<object | null>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    visible.current = {};
    return () => {
      visible.current = null;
      setHeld((now) => (now.date === date ? noWork(date) : now));
    };
  }, [date]);

  /** Changes what this day has come to; a day that is no longer the one shown is not touched. */
  const change = (day: LocalDate, next: (now: Work) => Work): void =>
    setHeld((now) => (now.date === day ? next(now) : now));

  const process = (files: ReadonlyArray<File | PhotoRetry>): void => {
    const surface = visible.current;
    if (surface === null || files.length === 0) return;
    const count = files.length;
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
    pickPhotos(date, files, (result) => {
      if (visible.current !== surface) return false;
      change(date, (now) => ({
        ...now,
        ids: "input" in result ? [...now.ids, result.input.id] : now.ids,
        failed: "why" in result ? [...now.failed, result] : now.failed,
        reducing: now.reducing - 1,
        done: now.done + 1,
      }));
      return true;
    });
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
          ? () => process(work.failed.flatMap((each) => ("retry" in each ? [each.retry] : [])))
          : undefined,
    pick: process,
    pickerRef,
  };
};
