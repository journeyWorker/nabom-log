/**
 * The rows of one day as its page draws them: the plans that are on it (a plan over several days is on each of its
 * days), the ones with no time first, then the ones at a time by when they start; and a time is written once, as a head
 * over the rows that have it.
 */
import type { LocalDate } from "~/shared/lib/dates.ts";
import { formatClockRange } from "~/shared/lib/clock.ts";
import type { Entry } from "./entry.ts";

/** The rows that are on `day`: it is between a plan's first day and its last. */
export const rowsOn = (entries: ReadonlyArray<Entry>, day: LocalDate): ReadonlyArray<Entry> =>
  entries.filter((entry) => entry.on <= day && day <= entry.lastOn);

/** The rows that count on `day` (its last, for a plan over several days): what the day's numbers are made of. */
export const countedOn = (rows: ReadonlyArray<Entry>, day: LocalDate): ReadonlyArray<Entry> =>
  rows.filter((entry) => entry.lastOn === day);

/** The time a row of the list says, as its block on the axis says it: when it really was once it is done, else its plan; none for a plan with no time. */
export const clockOf = (entry: Entry): string | undefined => {
  if (entry.when?.kind !== "timed") return undefined;
  return entry.state === "done" && entry.actual !== undefined
    ? formatClockRange(entry.actual.start, entry.actual.end)
    : formatClockRange(entry.when.start, entry.when.end);
};

/** One head and the rows under it; the first group, the plans with no time, has no head. */
export interface TimeGroup {
  readonly head: string | undefined;
  readonly rows: ReadonlyArray<Entry>;
}

const timed = (entry: Entry): { start: string; end: string } | undefined =>
  entry.when?.kind === "timed" ? { start: entry.when.start, end: entry.when.end ?? "" } : undefined;

/** The groups of a day, in the order they are drawn. Rows of the same time are one group; the order of the rows written is kept inside it. */
export const groupsOf = (rows: ReadonlyArray<Entry>): ReadonlyArray<TimeGroup> => {
  const plain = rows.filter((entry) => timed(entry) === undefined);
  const at = rows
    .flatMap((entry) => {
      const time = timed(entry);
      return time === undefined ? [] : [{ entry, ...time }];
    })
    .toSorted((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const groups: Array<{ head: string; rows: Array<Entry> }> = [];
  for (const { entry, start, end } of at) {
    const head = formatClockRange(start, end === "" ? undefined : end);
    const last = groups.at(-1);
    if (last?.head === head) last.rows.push(entry);
    else groups.push({ head, rows: [entry] });
  }
  return [...(plain.length === 0 ? [] : [{ head: undefined, rows: plain }]), ...groups];
};
