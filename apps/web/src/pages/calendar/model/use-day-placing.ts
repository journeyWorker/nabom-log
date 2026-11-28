import { useState } from "react";
import { useScheduleActions, type Entry } from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { Landing } from "./axis-point.ts";
import { toTime } from "./day-axis.ts";
import { usePutOnDay } from "./put-on-day.ts";
import type { Span } from "./time-steps.ts";

/**
 * What is done to the time of the day's blocks and what is put on the day: the to-dos in hand (from 600px a to-do is held
 * by `날짜에 놓기`, and a press on a free place of the axis puts it there, the next one after it), the outline of where a
 * carried row would land, the block whose time is set in `시간 맞추기` with where the buttons have put it, and the writes of
 * a dragged block, of a row dropped on the axis and of a press on it.
 */
export function useDayPlacing(date: LocalDate, lines: ReadonlyArray<Entry>) {
  const actions = useScheduleActions();
  const { put } = usePutOnDay();
  const [held, setHeld] = useState<ReadonlyArray<PlanItem>>([]);
  const [ghost, setGhost] = useState<Span | undefined>(undefined);
  const [adjustKey, setAdjustKey] = useState<string | undefined>(undefined);
  const [preview, setPreview] = useState<Span | undefined>(undefined);
  const adjusting = lines.find((entry) => entry.key === adjustKey);

  const timeOf = (span: Span) => ({ start: toTime(span.start), end: toTime(span.end) });
  return {
    held,
    setHeld,
    /** The props of the axis that are about time and putting. */
    axis: {
      adjusting:
        adjusting !== undefined && preview !== undefined
          ? { key: adjusting.key, span: preview }
          : undefined,
      held: held.length > 0,
      ghost,
      onAdjust: (entry: Entry) => setAdjustKey(entry.key),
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
    /** The props of `시간 맞추기`. */
    sheet: {
      entry: adjusting,
      onPreview: setPreview,
      onClose: () => setAdjustKey(undefined),
    },
    /** The props of the column beside the day, and of a plan's page there, that are about putting. */
    side: {
      heldId: held[0]?.id,
      onHold: setHeld,
      onGhost: setGhost,
      /** A row carried from the column was let go over the axis (a time) or over the band above it (none). */
      onDrop: (item: PlanItem, landing: Landing): void => {
        setHeld((now) => now.filter((each) => each.id !== item.id));
        void put(item, date, landing.kind === "time" ? timeOf(landing.span) : undefined);
      },
    },
  };
}
