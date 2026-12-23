import type { ReactNode } from "react";
import { EndGhost, type Entry } from "~/entities/plan-item/index.ts";
import { ReorderList } from "~/shared/ui/index.ts";
import { PlanRow } from "../plan-row.tsx";

/**
 * The day as a list (`목록`, D100), the way the day opens: the routines' line, then every row of the day in the day's order
 * (the order the person carried them into; the rows it does not name after them, in the order they were written), a plan
 * at a time among them with its time under its title (a plan over several days, the trace of one that was postponed and a
 * plan of a later day done early are rows of it too), and at the end the line to write the next. A row is carried by its
 * handle to a new place (`ReorderList`); its body keeps the slide and the hold that postpone it. Nothing is folded and
 * nothing is sorted by time: what is to be done is read before when. A day with nothing on it is its routines and the line
 * to write. It is the head of the day's one scroll, as the band is in the timetable.
 */
export function DayList({
  rows,
  bonus,
  routines,
  foot,
  onToggle,
  onOpen,
  onDefer,
  onReorder,
  ending = false,
  onPlaceEnd,
  place = false,
}: {
  /** The day's rows in the order they were written. */
  readonly rows: ReadonlyArray<Entry>;
  /** The rows among them that are a plan done early for a later day (the acorn). */
  readonly bonus: (entry: Entry) => boolean;
  /** The routines' line. */
  readonly routines: ReactNode;
  /** The line that writes a new one and what is said of the writes waiting. */
  readonly foot: ReactNode;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  readonly onDefer: (entry: Entry) => void;
  /** The rows in their new order, once one is let go elsewhere or moved by a button. */
  readonly onReorder: (keys: ReadonlyArray<string>) => Promise<boolean>;
  /** A row carried from the column beside the day is over it, or a to-do is in hand: where it would stand, at the end, is outlined. */
  readonly ending?: boolean;
  /** A to-do is in hand: the outline at the end is a place to press. */
  readonly onPlaceEnd?: (() => void) | undefined;
  /** A row's time says where the plan is too. */
  readonly place?: boolean;
}) {
  return (
    <div data-slot="day-list" className="px-margin pb-6">
      {routines}
      <ReorderList
        items={rows}
        keyOf={(entry) => entry.key}
        nameOf={(entry) => entry.title}
        onReorder={onReorder}
        slot="list-rows"
        rowClassName="border-b border-border"
      >
        {(entry) => (
          <PlanRow
            entry={entry}
            bonus={bonus(entry)}
            withTime
            place={place}
            onToggle={onToggle}
            onOpen={onOpen}
            onDefer={onDefer}
          />
        )}
      </ReorderList>
      <EndGhost show={ending} onPlace={onPlaceEnd} />
      {foot}
    </div>
  );
}
