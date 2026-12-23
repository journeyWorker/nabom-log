/**
 * Writes the server applied, kept for the screens to draw until the reads they draw on were asked after it: a write
 * never shows as undone between "the server has it" and "the screen read it back" (a sticker that peeled off and stuck
 * again). Reads and writes are put in one order, a count this page keeps: a read takes its place when it is asked (each
 * try of it), a write when the server's answer to it comes. A read shows a write iff it was asked after that answer came,
 * for the server applied the write before it answered. No clock is asked: the device's can be put back (by hand, by the
 * network's time), and a read made after a write would then look older than it, or one made before it newer. Each read
 * decides for itself: a screen that was not open when the writes went up (the page a form left for) still holds the old
 * read and draws the writes on it, and the read that lands later changes nothing it shows.
 */
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useMemo, useSyncExternalStore } from "react";
import { answeredHead, heardHead, onHeadHeard } from "../api/journal-head.ts";
import type { OutboxRow } from "./db.ts";

/**
 * A write the server applied, with how far the person's journal had reached when its answer came (`head`): a read asked
 * from that point on has it, whichever window asked it (the device's copy of the reads is compared by it, `persist.ts`).
 */
export type AppliedWrite = OutboxRow & { readonly head: number };

/** A write the server applied, and its place in the order of this page's reads and writes. */
export type AppliedRow = AppliedWrite & { readonly appliedIn: number };

/* the last place given: places only grow, whatever the clock does */
let last = 0;
/** One try of a read: its place, the end of the journal the page had heard when it was asked, the signal it was asked
 *  with (its answer's head is kept by it) and whether it only adds pages to the ones the read holds. */
interface Try {
  readonly place: number;
  readonly heard: number;
  readonly signal: AbortSignal | undefined;
  readonly more: boolean;
}
/* the latest try of each read; where the read whose answer each holds was asked, and how far the journal had reached then */
const asked = new WeakMap<object, Try>();
const held = new WeakMap<object, number>();
const heldAt = new WeakMap<object, number>();
let rows: ReadonlyArray<AppliedRow> = [];
/* the place of the last write the album shows (photos, days, emotions), whether or not it is still kept: `appliedRows` lets
   go of a write no open read waits for, and a read nobody has open is still older than it */
let lastOfAlbum = 0;
/* the screens: told of every change of what they draw (a write kept or let go, a read landed) */
const listeners = new Set<() => void>();
const notify = (): void => {
  for (const listener of listeners) listener();
};

/** What changed of the writes kept: the ones kept, and the ones let go. */
export interface AppliedChange {
  readonly kept: ReadonlyArray<AppliedRow>;
  readonly gone: ReadonlyArray<AppliedRow>;
}
/* the device's copy of them (`persist.ts`): told of the writes only, and only of what changed */
const appliedListeners = new Set<(change: AppliedChange) => void>();
const tell = (change: AppliedChange): void => {
  for (const listener of appliedListeners) listener(change);
};

const keep = (row: AppliedWrite): AppliedRow => {
  last += 1;
  if (/^(?:photos|days|emotions)\./.test(row.operation)) lastOfAlbum = last;
  return { ...row, appliedIn: last };
};

/** Keeps `row`, which the server has just applied: every read asked from now on has it. */
export const holdApplied = (row: AppliedWrite): void => {
  const kept = keep(row);
  rows = [...rows, kept];
  notify();
  tell({ kept: [kept], gone: [] });
};

/**
 * Keeps `brought`, the writes the device kept for the reads it brought back (`persist.ts`), in their order: every read
 * asked from now on has them. The device has them already, and is not told of them.
 */
export const holdBroughtBack = (brought: ReadonlyArray<AppliedWrite>): void => {
  if (brought.length === 0) return;
  rows = [...rows, ...brought.map(keep)];
  notify();
};

/**
 * `read` (a query of the reads' cache) is asked of the server, once more or for the first time, with `signal`. `more`:
 * the try only adds pages to the ones the read holds (the next month of a list read a month at a time), which stay as
 * old as they are.
 */
export const readAsked = (read: object, signal?: AbortSignal, more = false): void => {
  last += 1;
  asked.set(read, { place: last, heard: heardHead(), signal, more });
};

/**
 * The server's answer to `read` is what it holds now: the answer to its latest try. It has every write up to the head
 * that answer said (a read of nobody's says none: it has what the page had heard when it was asked). A try that added
 * pages holds the older ones too: the read is as old as the oldest of them.
 */
export const readLanded = (read: object): void => {
  const ask = asked.get(read);
  const place = ask?.place ?? 0;
  const head =
    (ask?.signal === undefined ? undefined : answeredHead(ask.signal)) ?? ask?.heard ?? 0;
  held.set(read, ask?.more === true ? Math.min(held.get(read) ?? 0, place) : place);
  heldAt.set(read, ask?.more === true ? Math.min(heldAt.get(read) ?? 0, head) : head);
  notify();
};

/** `read` holds what the device's copy kept of it, a read that was asked when the journal had reached `head`. */
export const readBroughtBack = (read: object, head: number): void => {
  heldAt.set(read, head);
};

/** Where the read whose answer `read` holds was asked: 0 for none this page asked (one brought back from the device). */
export const readOrder = (read: object): number => held.get(read) ?? 0;

/**
 * Whether `read` (a query of the reads' cache) holds an answer older than a write of photos, days or emotions the
 * server has applied: what it shows of the album may be out of date. One brought back from the device that is behind
 * the journal the page has heard of is, whatever it lacks.
 */
export const readOutdated = (read: object): boolean => {
  // nothing was ever read: there is no answer to be old
  if (!heldAt.has(read)) return false;
  const order = readOrder(read);
  return order < lastOfAlbum || (order === 0 && readHead(read) < heardHead());
};

/**
 * How far the person's journal had reached when the read `read` holds was asked: it has every write up to there. The
 * order of the reads of the device's windows, whatever their clocks say; 0 for a read with nothing known of it.
 */
export const readHead = (read: object): number => heldAt.get(read) ?? 0;

/** The writes kept, in the order the server applied them. */
export const appliedRows = (): ReadonlyArray<AppliedRow> => rows;

/** Lets go of the writes `reflected` says every read already has. */
export const releaseApplied = (reflected: (row: AppliedRow) => boolean): void => {
  const gone = rows.filter(reflected);
  if (gone.length === 0) return;
  const going = new Set(gone);
  rows = rows.filter((row) => !going.has(row));
  notify();
  tell({ kept: [], gone });
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * `listener` is told each time writes are kept or let go, with what changed (the device keeps a copy of them,
 * `persist.ts`); never when a read lands, which changes none of them. Returns the way to stop.
 */
export const onAppliedChange = (listener: (change: AppliedChange) => void): (() => void) => {
  appliedListeners.add(listener);
  return () => void appliedListeners.delete(listener);
};

const subscribeOutdated = (listener: () => void): (() => void) => {
  const stops = [subscribe(listener), onHeadHeard(listener)];
  return () => {
    for (const stop of stops) stop();
  };
};

/** `readOutdated` of the read with the key `queryKey`, told again as writes are applied and reads land. */
export const useReadOutdated = (queryKey: QueryKey): boolean => {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    subscribeOutdated,
    () => {
      const read = cache.find({ queryKey, exact: true });
      return read !== undefined && readOutdated(read);
    },
    () => false,
  );
};

/**
 * Where the oldest of the reads of `reads` (their query keys) was asked, in the order of this page's reads and writes:
 * 0 when one of them was not asked by this page (none in the cache, or one brought back from the device). It changes as
 * each of them lands.
 */
export const useReadOrder = (reads: ReadonlyArray<QueryKey>): number => {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    subscribe,
    () =>
      reads.length === 0
        ? 0
        : Math.min(
            ...reads.map((queryKey) => {
              const read = cache.find({ queryKey, exact: true });
              return read === undefined ? 0 : readOrder(read);
            }),
          ),
    () => 0,
  );
};

/**
 * The writes of `owner` the server applied that the reads of `reads` (their query keys) do not all have: those applied
 * after the oldest of them was asked (`useReadOrder`). All of them when no read is given (what only says that a write went
 * up). Nobody's, while it is not known whose screen this is: a write of one person is never drawn for another.
 */
export const useSettlingRows = (
  owner: string | undefined,
  reads: ReadonlyArray<QueryKey> = [],
): ReadonlyArray<AppliedRow> => {
  const all = useSyncExternalStore(
    subscribe,
    () => rows,
    () => rows,
  );
  const oldest = useReadOrder(reads);
  return useMemo(
    () => all.filter((row) => owner !== undefined && row.owner === owner && row.appliedIn > oldest),
    [all, owner, oldest],
  );
};
