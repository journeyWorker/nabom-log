import { useIsPresent } from "motion/react";
import { useState, type ReactNode, type RefCallback } from "react";
import { useBandOpen } from "../../model/use-band-open.ts";
import { EndGhost, type Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { Pressable, ReorderList } from "~/shared/ui/index.ts";
import { IconChevronUp } from "~/shared/ui/art/index.ts";
import { PlanRow } from "../plan-row.tsx";

/** How many plans with no time the band shows before the rest is `2개 더`: one row past them is shown, not folded (`N개 더` and `접기` take a row of room each, more than the one row it hides). */
export const BAND_ROWS = 3;

/**
 * What has no time, over the axis, at its own height and cut by nothing: the routines, the plans over several days at the
 * head of the rows, the day's plans that have no time in the day's order (three, and `N개 더` for the rest), and at the end
 * the line to write a new one. The rows are carried by their handles like the list's (`ReorderList`): the band is a part of
 * the day's list, so a row moved here keeps the plans at a time, which are not in it, where they stand in the list
 * (`reorderPart`). It is the head of the day's one scroll (`use-day-scroll.ts`), so what does not fit the screen is reached
 * by scrolling the day, and `N개 더` opens the rest under the third row, what is below giving room (D40): a change the
 * person made.
 */
export function UntimedBand({
  ref,
  date,
  spans,
  rows,
  bonus,
  routines,
  foot,
  added,
  onToggle,
  onOpen,
  onDefer,
  onReorder,
  ending = false,
  onPlaceEnd,
}: {
  readonly ref: RefCallback<HTMLDivElement>;
  readonly date: LocalDate;
  readonly spans: ReadonlyArray<Entry>;
  /** The plans with no time, in the day's order. */
  readonly rows: ReadonlyArray<Entry>;
  /** The rows among them that are a plan done early for a later day (the acorn). */
  readonly bonus: (entry: Entry) => boolean;
  /** The routines' lines (the place of the routine row: `routine-row` moves what is in it). */
  readonly routines: ReactNode;
  /** The line that writes a new one and what is said of the writes waiting. */
  readonly foot: ReactNode;
  /** Counts the lines written in the band: a new one opens out what was folded (it is put at the end, where `N개 더` hides). */
  readonly added: number;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  readonly onDefer: (entry: Entry) => void;
  /** The rows the band shows, in their new order. */
  readonly onReorder: (keys: ReadonlyArray<string>) => Promise<boolean>;
  /** A row carried from the column beside the day is over it, or a to-do is in hand: where it would stand, at the end, is outlined. */
  readonly ending?: boolean;
  /** A to-do is in hand: the outline at the end is a place to press. */
  readonly onPlaceEnd?: (() => void) | undefined;
}) {
  const present = useIsPresent();
  const [all, setAll] = useBandOpen(date);
  const [seen, setSeen] = useState(added);
  if (seen !== added) {
    setSeen(added);
    setAll(true);
  }
  const more = rows.length - BAND_ROWS;
  const folds = more >= 2;
  const shown = all || !folds ? rows : rows.slice(0, BAND_ROWS);
  const row = (entry: Entry) => (
    <PlanRow
      entry={entry}
      bonus={bonus(entry)}
      onToggle={onToggle}
      onOpen={onOpen}
      onDefer={onDefer}
    />
  );
  return (
    /* a band that leaves lets the ref go as it begins to, in the commit that attaches the next one's and before it:
       held until it was gone, its cleanup would take the next band's from the day's scroll */
    <div ref={present ? ref : undefined} data-slot="untimed-band" className="px-margin pb-2">
      {routines}
      {/* a plan over several days heads the rows: it is in the list's order, and here it is the day's frame */}
      {spans.length > 0 && (
        <ul data-slot="band-spans" className="flex flex-col">
          {spans.map((entry) => (
            <li key={entry.key} className="flex items-center border-b border-border">
              <span aria-hidden className="size-target shrink-0" />
              {row(entry)}
            </li>
          ))}
        </ul>
      )}
      <ReorderList
        items={shown}
        keyOf={(entry) => entry.key}
        nameOf={(entry) => entry.title}
        onReorder={onReorder}
        slot="band-rows"
        rowClassName="border-b border-border"
      >
        {row}
      </ReorderList>
      {(all || !folds) && <EndGhost show={ending} onPlace={onPlaceEnd} />}
      {/* the face of the app's fold (`AccordionTrigger`): the rest opens in the same list, so a row is carried past the third */}
      {folds && (
        <Pressable
          data-slot="band-more"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="flex min-h-row w-full items-center justify-between gap-3 rounded-chip text-left text-label font-bold text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {all ? m.common_fold() : m.day_more_rows({ count: more })}
          <IconChevronUp
            size={16}
            aria-hidden
            className={`shrink-0 transition-transform duration-base ease-enter motion-reduce:transition-none ${all ? "" : "rotate-180"}`}
          />
        </Pressable>
      )}
      {/* folded, the row would stand past the rows `N개 더` hides: the outline is under it, not among the three */}
      {!all && folds && <EndGhost show={ending} onPlace={onPlaceEnd} />}
      {foot}
    </div>
  );
}
