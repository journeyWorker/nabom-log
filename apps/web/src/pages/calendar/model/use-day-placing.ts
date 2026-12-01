import { useState } from "react";
import {
  toTime,
  useScheduleActions,
  usePutOnDay,
  type Entry,
  type Landing,
  type Span,
} from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useFollowPlaced } from "./use-follow-placed.ts";

/**
 * What is done to the time of the day's blocks and what is put on the day: the to-dos in hand (from 600px a to-do is held
 * by `날짜에 놓기`, and a press on a free place of the axis puts it there, the next one after it), the outline of where a
 * carried row would land, and the writes of a dragged block, of a row dropped on the axis and of a press on it.
 */
export function useDayPlacing(date: LocalDate, lines: ReadonlyArray<Entry>) {
  const actions = useScheduleActions();
  const { put } = usePutOnDay();
  const [held, setHeld] = useState<ReadonlyArray<PlanItem>>([]);
  const [ghost, setGhost] = useState<Span | undefined>(undefined);
  const [untimedOver, setUntimedOver] = useState(false);
  /* a row let go on the day with no time is the last of it: the day follows it there once it is drawn (`followEnd`) */
  const [followEnd, setFollowEnd] = useState(false);

  useFollowPlaced(followEnd, () => setFollowEnd(false), lines);
  const timeOf = (span: Span) => ({ start: toTime(span.start), end: toTime(span.end) });
  return {
    held,
    setHeld,
    /** A carried row is over the day with no time: the end of the day's rows shows where it would stand. */
    untimedOver,
    /** A carried row is over the day, with a time or with none: the day's own rows take no hover (`data-receiving`), so no row looks like the place it goes. */
    receiving: untimedOver || ghost !== undefined,
    /** The props of the axis that are about time and putting. */
    axis: {
      held: held.length > 0,
      ghost,
      /** A block was dragged: a plan that is done changes the time it really took, one that is not changes its plan. */
      onCommit: (entry: Entry, span: Span): Promise<boolean> =>
        entry.state === "done" || entry.ref.kind !== "item"
          ? actions.recordTime(entry, timeOf(span))
          : actions.update(entry.ref.id, { when: { kind: "timed", ...timeOf(span) } }),
      /** A free place of the axis was pressed with a to-do in hand: it is put there and the next one is in hand. */
      onPlace: (slot: Span): void => {
        const [item, ...rest] = held;
        if (item === undefined) return;
        setHeld(rest);
        void put(item, date, timeOf(slot)).then((kept) => {
          if (!kept) setHeld((now) => [item, ...now]);
        });
      },
    },
    /** The props of the column beside the day, and of a plan's page there, that are about putting. */
    side: {
      heldId: held[0]?.id,
      onHold: setHeld,
      onGhost: setGhost,
      onUntimed: setUntimedOver,
      /** A row carried from the column was let go over the axis (a time) or over the band above it (none). */
      onDrop: (item: PlanItem, landing: Landing): void => {
        setHeld((now) => now.filter((each) => each.id !== item.id));
        setUntimedOver(false);
        if (landing.kind !== "time") setFollowEnd(true);
        void put(item, date, landing.kind === "time" ? timeOf(landing.span) : undefined);
      },
    },
  };
}
