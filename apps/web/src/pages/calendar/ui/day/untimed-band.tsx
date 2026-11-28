import { useState, type ReactNode, type RefObject } from "react";
import { useBandOpen } from "../../model/use-band-open.ts";
import type { Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { PlanRow } from "../plan-row.tsx";

/** How many plans with no time the band shows before the rest is `2개 더`. */
export const BAND_ROWS = 3;

/**
 * What has no time, over the axis, at its own height and cut by nothing: the routines, the plans over several days at the
 * head of the rows, the day's plans that have no time (three, and `N개 더` for the rest), and at the end the line to write a
 * new one. It is the head of the day's one scroll (`use-day-scroll.ts`), so what does not fit the screen is reached by
 * scrolling the day, and `N개 더` opens the rest in 200ms with what is below giving room (D40): a change the person made.
 */
export function UntimedBand({
  ref,
  date,
  spans,
  rows,
  bonus,
  slides,
  routines,
  foot,
  added,
  onToggle,
  onOpen,
  onDefer,
}: {
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly date: LocalDate;
  readonly spans: ReadonlyArray<Entry>;
  readonly rows: ReadonlyArray<Entry>;
  /** The rows among them that are a plan done early for a later day (the acorn). */
  readonly bonus: (entry: Entry) => boolean;
  readonly slides: number;
  /** The routines' lines (the place of the routine row: `routine-row` moves what is in it). */
  readonly routines: ReactNode;
  /** The line that writes a new one and what is said of the writes waiting. */
  readonly foot: ReactNode;
  /** Counts the lines written in the band: a new one opens out what was folded (it is put at the end, where `N개 더` hides). */
  readonly added: number;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  readonly onDefer: (entry: Entry) => void;
}) {
  const [all, setAll] = useBandOpen(date);
  const [seen, setSeen] = useState(added);
  if (seen !== added) {
    setSeen(added);
    setAll(true);
  }
  const first = rows.slice(0, BAND_ROWS);
  const rest = rows.slice(BAND_ROWS);
  const row = (entry: Entry) => (
    <PlanRow
      key={entry.key}
      entry={entry}
      slides={slides}
      bonus={bonus(entry)}
      onToggle={onToggle}
      onOpen={onOpen}
      onDefer={onDefer}
    />
  );
  return (
    <div ref={ref} data-slot="untimed-band" className="px-page pb-2">
      {routines}
      <ul data-slot="band-rows" className="flex flex-col">
        {spans.map(row)}
        {first.map(row)}
      </ul>
      <Collapse show={all && rest.length > 0} opens={0.2} closes={0.2}>
        <ul data-slot="band-rows" className="flex flex-col">
          {rest.map(row)}
        </ul>
      </Collapse>
      {rest.length > 0 && (
        <Pressable
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="flex h-row items-center rounded-chip text-label text-muted-foreground"
        >
          {all ? m.common_fold() : m.day_more_rows({ count: rest.length })}
        </Pressable>
      )}
      {foot}
    </div>
  );
}
