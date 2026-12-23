import { useEffect, useRef, useState, type RefObject } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import {
  holdsOriginal,
  type PhotoFill,
  type PhotoIntakeFailure as Failed,
  type PhotoReplace,
  type PhotoRetry,
  type PhotoSlotFailure,
  type PhotoSlotRow,
} from "~/shared/outbox/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { useSync } from "~/shared/sync/index.ts";

export interface AddPhotos {
  /** Photos being made smaller on this device right now: while there are, the chooser waits. */
  readonly reducing: number;
  /** Of the photos of the last pick: how many are done (made smaller and kept) and how many were picked, for `2/3`. */
  readonly done: number;
  readonly total: number;
  /**
   * Places that are not of the last pick: they stood on the day when it began (an earlier pick's, or one being made
   * again after a restart) and it did not ask for them again.
   */
  readonly earlier: ReadonlySet<string>;
  /** Queued photo IDs, so the surface where they were picked can offer a retry. */
  readonly ids: ReadonlyArray<string>;
  /** Photos of the last pick that did not make it into the outbox (the others went on). */
  readonly failed: number;
  readonly why: PhotoSlotFailure | undefined;
  readonly dismissFailed: () => void;
  /** A place the person erased is no failure of the last pick any more. */
  readonly forget: (id: string) => void;
  /**
   * Retry the photos of the last pick: the ones whose original is kept are made again, and for the ones that could not
   * be read the chooser opens to fill their places. A photo that cannot be opened or is too large needs a different
   * file instead.
   */
  readonly retry: (() => void) | undefined;
  /** The same for one place, asked of the place itself. `waits`: it needs the chooser, which takes no press yet. */
  readonly retryPlace: (
    place: PhotoSlotRow,
  ) => { readonly run: () => void; readonly waits: boolean } | undefined;
  /**
   * The files of the chooser, read in this event. `replace`: `다른 사진 고르기`, the first of them takes that photo's
   * place.
   */
  readonly pick: (files: ReadonlyArray<File>, replace?: PhotoReplace) => void;
  /** The chooser's button was pressed: a press of the person's own fills no place. */
  readonly choose: () => void;
  readonly pickerRef: RefObject<HTMLButtonElement | null>;
}

/** A second try can help: the file could not be read (another one is picked), or the original is kept. */
const originalKept = (why: PhotoSlotFailure): boolean => why === "storage" || why === "other";

/**
 * The words of a strip that speaks of several photos: one not read comes first, then the ones with an original to try
 * again, then the ones only another file can help.
 */
const whyOf = (failed: ReadonlyArray<Failed>): PhotoSlotFailure | undefined => {
  if (failed.length === 0) return undefined;
  if (failed.some((each) => each.why === "read")) return "read";
  const kept = failed.filter((each) => originalKept(each.why));
  if (kept.length > 0) return kept.every((each) => each.why === "other") ? "other" : "storage";
  return failed.some((each) => each.why === "format") ? "format" : "size";
};

/** What the picks on one day have come to. It belongs to that day: another day starts with none. */
interface Work {
  readonly date: LocalDate;
  readonly reducing: number;
  readonly done: number;
  readonly total: number;
  readonly ids: ReadonlyArray<string>;
  readonly failed: ReadonlyArray<Failed>;
  readonly earlier: ReadonlySet<string>;
}

const NO_PLACES: ReadonlyArray<PhotoSlotRow> = [];

const noWork = (date: LocalDate): Work => ({
  date,
  reducing: 0,
  done: 0,
  total: 0,
  ids: [],
  failed: [],
  earlier: new Set(),
});

/**
 * Only the presentation belongs to the current day; accepted files keep running in account sync. `standing`: the places
 * on the day now, for a screen that draws them.
 */
export const useAddPhotos = (
  date: LocalDate,
  standing: ReadonlyArray<PhotoSlotRow> = NO_PLACES,
): AddPhotos => {
  const { pickPhotos } = useSync();
  const owner = useViewer().data?.id;
  const [held, setHeld] = useState<Work>(() => noWork(date));
  // the day is read from here: the state of another day is none at this render, not one render later
  const work = held.date === date ? held : noWork(date);
  const visible = useRef<object | null>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);
  /* the places the next files fill: set by a `다시 해보기` that opens the chooser, and only for that opening */
  const fill = useRef<{ readonly date: LocalDate; readonly places: ReadonlyArray<PhotoFill> }>(
    undefined,
  );
  const retrying = useRef(false);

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

  const process = (
    files: ReadonlyArray<File | PhotoRetry>,
    places?: ReadonlyArray<PhotoFill>,
  ): void => {
    const surface = visible.current;
    if (surface === null || files.length === 0) return;
    const count = files.length;
    setHeld((now) => {
      const at = now.date === date ? now : noWork(date);
      const finished = at.total === at.done;
      const earlier = new Set(finished ? standing.map((place) => place.id) : at.earlier);
      for (const file of files) if (!(file instanceof File)) earlier.delete(file.id);
      return {
        ...at,
        earlier,
        failed: [],
        reducing: at.reducing + count,
        done: finished ? 0 : at.done,
        total: (finished ? 0 : at.total) + count,
      };
    });
    pickPhotos(
      date,
      files,
      (result) => {
        if (visible.current !== surface) return false;
        change(date, (now) => ({
          ...now,
          ids: "input" in result ? [...now.ids, result.input.id] : now.ids,
          failed: "why" in result ? [...now.failed, result] : now.failed,
          reducing: now.reducing - 1,
          done: now.done + 1,
        }));
        return true;
      },
      places,
    );
  };

  /** Opens the chooser for the places of photos that could not be read. */
  const chooseFor = (places: ReadonlyArray<PhotoFill>): void => {
    fill.current = { date, places };
    retrying.current = true;
    pickerRef.current?.click();
    retrying.current = false;
  };

  const unread = work.failed
    .flatMap(({ why, id, order }) => (why === "read" && order !== undefined ? [{ id, order }] : []))
    .toSorted((a, b) => a.order - b.order);
  const kept = work.failed.filter((each) => originalKept(each.why));
  return {
    reducing: work.reducing,
    done: work.done,
    total: work.total,
    ids: work.ids,
    earlier: work.earlier,
    failed: work.failed.length,
    why: whyOf(work.failed),
    dismissFailed: () => change(date, (now) => ({ ...now, failed: [] })),
    forget: (id) =>
      change(date, (now) => ({ ...now, failed: now.failed.filter((each) => each.id !== id) })),
    retry:
      unread.length === 0 && kept.length === 0
        ? undefined
        : () => {
            if (unread.length > 0) chooseFor(unread);
            if (kept.length > 0) process(kept.map(({ id }) => ({ id })));
          },
    retryPlace: ({ id, order, original, failed }) => {
      if (failed === undefined || failed === "format" || failed === "size") return undefined;
      if (failed !== "read" && (original || (owner !== undefined && holdsOriginal(owner, id))))
        return { run: () => process([{ id }]), waits: false };
      // the chooser's button takes no press while photos are being made small
      return { run: () => chooseFor([{ id, order }]), waits: work.reducing > 0 };
    },
    pick: (files) => {
      const places = fill.current?.date === date ? fill.current.places : undefined;
      fill.current = undefined;
      process(files, places);
    },
    choose: () => {
      if (!retrying.current) fill.current = undefined;
    },
    pickerRef,
  };
};
