import { useEffect, useState } from "react";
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
 * by `날짜에 놓기`, and a press on a free place of the axis puts it there, the next one after it; Esc lets go of it as
 * `그만두기` does), the outline of where a carried row would land, and the writes of a dragged block, of a row dropped on
 * the axis and of a press on it.
 */
export function useDayPlacing(
  date: LocalDate,
  lines: ReadonlyArray<Entry>,
  /** A row was put on the day with no time: the band over the axis opens out, for it is put at the end, where `N개 더` hides. */
  onUntimedPut: () => void,
) {
  const actions = useScheduleActions();
  const { put } = usePutOnDay();
  const [held, setHeld] = useState<ReadonlyArray<PlanItem>>([]);
  const [ghost, setGhost] = useState<Span | undefined>(undefined);
  const [untimedOver, setUntimedOver] = useState(false);
  /* the day of the week strip a carried row is over: outlined, as a day of the small month is */
  const [overDay, setOverDay] = useState<LocalDate | undefined>(undefined);
  /* a row let go on the day with no time is the last of it: the day follows it there once it is drawn (`followEnd`) */
  const [followEnd, setFollowEnd] = useState(false);

  useFollowPlaced(followEnd, () => setFollowEnd(false), lines);
  /* Esc lets go of what is in hand, as `그만두기` does; an Esc in a layer over the day (a sheet, a question) is the layer's.
     It is taken first (the capture) and only once: the plan's page beside the day, which Esc also leaves, keeps it */
  const holding = held.length > 0;
  useEffect(() => {
    if (!holding) return undefined;
    const escape = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (
        event.target instanceof Element &&
        event.target.closest("[role=dialog], [role=alertdialog]") !== null
      )
        return;
      event.preventDefault();
      setHeld([]);
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [holding]);
  const timeOf = (span: Span) => ({ start: toTime(span.start), end: toTime(span.end) });
  /* the first to-do in hand is put on a day (this one at a time, or with none: the last of it, where the day follows it; another day with none) and the next is in hand */
  const putHeld = (
    time: { start: string; end: string } | undefined,
    day: LocalDate = date,
  ): void => {
    const [item, ...rest] = held;
    if (item === undefined) return;
    setHeld(rest);
    if (time === undefined && day === date) {
      setFollowEnd(true);
      onUntimedPut();
    }
    void put(item, day, time).then((kept) => {
      if (!kept) setHeld((now) => [item, ...now]);
    });
  };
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
      onPlace: (slot: Span): void => putHeld(timeOf(slot)),
    },
    /** The end of the day's rows (the list, the band): outlined while a row is carried over it or a to-do is in hand, and pressable with one in hand. */
    end: {
      show: untimedOver || held.length > 0,
      onPlace: held.length > 0 ? (): void => putHeld(undefined) : undefined,
    },
    /** The days of the week strip: outlined while a row is carried over one, and pressable with a to-do in hand (it is put on that day with no time). */
    days: {
      over: overDay,
      onPlace: held.length > 0 ? (day: LocalDate): void => putHeld(undefined, day) : undefined,
    },
    /** The props of the column beside the day, and of a plan's page there, that are about putting. */
    side: {
      heldId: held[0]?.id,
      onHold: setHeld,
      onGhost: setGhost,
      onUntimed: setUntimedOver,
      onOverDay: setOverDay,
      /** A row carried from the column was let go over the axis (a time), over the band above it (none), or over a day of the week strip (that day, none). */
      onDrop: (item: PlanItem, landing: Landing): void => {
        setHeld((now) => now.filter((each) => each.id !== item.id));
        setUntimedOver(false);
        setOverDay(undefined);
        if (landing.kind === "untimed" || (landing.kind === "day" && landing.day === date)) {
          setFollowEnd(true);
          onUntimedPut();
        }
        void put(
          item,
          landing.kind === "day" ? landing.day : date,
          landing.kind === "time" ? timeOf(landing.span) : undefined,
        );
      },
    },
  };
}
