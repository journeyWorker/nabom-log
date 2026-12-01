/**
 * Writes the server applied, kept for the screens to draw until the reads they draw on were made after it: a write
 * never shows as undone between "the server has it" and "the screen read it back" (a sticker that peeled off and
 * stuck again). A read shows a write iff it is older than the write (`appliedAt` is when the server's answer came;
 * a read that landed after it was asked after it too, for a read in flight is cancelled and asked again by the read
 * that follows the flush), so each read decides for itself: a screen that was not open when the writes went up (the
 * page a form left for) still has the old read in its cache and draws the writes on it, and the read that lands
 * later changes nothing it shows.
 */
import { useMemo, useSyncExternalStore } from "react";
import type { OutboxRow } from "./db.ts";

/**
 * A write the server applied, and when its answer came, on the clock of the reads (`dataUpdatedAt`): the device's clock,
 * and never before a read the device already had, for that read was made before the write whatever the clock says now.
 */
export type AppliedRow = OutboxRow & { readonly appliedAt: number };

let rows: ReadonlyArray<AppliedRow> = [];
const listeners = new Set<() => void>();
const notify = (): void => {
  for (const listener of listeners) listener();
};

/**
 * Keeps `row` the server applied. `readBefore` is the time of the newest read the write changes that the device has (0
 * when it has none): a clock put back since then (by hand, by the network's time, or reads kept from before it) would make
 * the write look older than that read, which would then seem to have it, and what the write put would vanish.
 */
export const holdApplied = (row: OutboxRow, readBefore: number): void => {
  rows = [...rows, { ...row, appliedAt: Math.max(Date.now(), readBefore + 1) }];
  notify();
};

/** The writes kept, in the order the server applied them. */
export const appliedRows = (): ReadonlyArray<AppliedRow> => rows;

/** Lets go of the writes `reflected` says every read already has. */
export const releaseApplied = (reflected: (row: AppliedRow) => boolean): void => {
  const kept = rows.filter((row) => !reflected(row));
  if (kept.length === rows.length) return;
  rows = kept;
  notify();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * The writes of `owner` the server applied that a read made at `readAt` does not have (all of them when the read is
 * not given: what only says that a write went up). Nobody's, while it is not known whose screen this is: a write of
 * one person is never drawn for another.
 */
export const useSettlingRows = (
  owner: string | undefined,
  readAt = 0,
): ReadonlyArray<AppliedRow> => {
  const all = useSyncExternalStore(
    subscribe,
    () => rows,
    () => rows,
  );
  return useMemo(
    () => all.filter((row) => owner !== undefined && row.owner === owner && row.appliedAt > readAt),
    [all, owner, readAt],
  );
};
