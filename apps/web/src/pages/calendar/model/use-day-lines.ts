import { useMemo } from "react";
import { blockOf, bonusOn, rowsOn, type Entry } from "~/entities/plan-item/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/**
 * When a row was written, as its id says it: a plan by its own id, the day of a repeat by its rule's (the ids are
 * UUIDv7 after a prefix of the kind, so they sort in the order they were made).
 */
const writtenAt = (entry: Entry): string => {
  const id = entry.ref.kind === "item" ? entry.ref.id : entry.ref.seriesId;
  return id.slice(id.indexOf("_") + 1);
};

/**
 * What of the day's read is drawn where. `lines` is every row of the day, the plans of later days done early on it with
 * them, in the order they were written (D100): the list (`목록`) is these, so a line just written is the last. The
 * timetable takes them apart: a plan at a time is a block of the axis, a postponed one is the trace it left (a row of
 * the band) whatever its time, the plans over several days head the band, and the rest are the band's rows.
 */
export function useDayLines(all: ReadonlyArray<Entry>, date: LocalDate) {
  /* a plan over several days is a row on each of its days, and counts on its last */
  const rows = useMemo(() => rowsOn(all, date), [all, date]);
  const bonus = useMemo(() => bonusOn(all, date), [all, date]);
  const lines = useMemo(
    () =>
      [...rows, ...bonus.filter((entry) => !rows.includes(entry))].toSorted((a, b) => {
        const [first, second] = [writtenAt(a), writtenAt(b)];
        return first < second ? -1 : first > second ? 1 : 0;
      }),
    [rows, bonus],
  );
  const blocks = useMemo(
    () =>
      lines.flatMap((entry) => {
        const block =
          entry.state === "postponed" || bonus.includes(entry) ? undefined : blockOf(entry);
        return block === undefined ? [] : [block];
      }),
    [lines, bonus],
  );
  const spans = useMemo(
    () => lines.filter((entry) => entry.when?.kind === "span" && entry.state !== "postponed"),
    [lines],
  );
  const untimed = useMemo(() => {
    const onBlocks = new Set(blocks.map((block) => block.entry.key));
    return lines.filter((entry) => !onBlocks.has(entry.key) && !spans.includes(entry));
  }, [lines, blocks, spans]);
  return { rows, bonus, lines, blocks, spans, untimed };
}
