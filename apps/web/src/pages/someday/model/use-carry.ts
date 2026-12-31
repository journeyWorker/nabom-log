import { Duration } from "effect";
import { useEffect, useRef, useState } from "react";
import {
  landingAt,
  toTime,
  useCarryOut,
  usePutOnDay,
  useUnplaced,
  type Point,
  type Span,
} from "~/entities/plan-item/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { afterDelay } from "~/shared/runtime/index.ts";

/** How long a row held over a day of the month takes to turn the hours to that day. */
const DWELL = Duration.millis(600);

/** What a row of a list is for the carry: its id (the to-do it names) and its title (what floats under the finger). */
export interface Carried {
  readonly id: string;
  readonly title: string;
}

/**
 * Carrying a row of the someday list out of it onto the place column beside it (07-responsive 5.1, D100 F6): the list's
 * handle carries it (`ReorderList` with `outside`), the hour it would stand in is outlined as it goes over the hours, a day
 * it is held over for 600ms becomes the day the hours show, and let go over a free hour it is put there (a quarter of an
 * hour down, an hour long), over a day of the month it is put on that day with no time, and anywhere else it goes back and
 * nothing changes. A line that is done is not put on a day.
 */
export function useCarry({
  day,
  onDay,
}: {
  readonly day: LocalDate;
  readonly onDay: (day: LocalDate) => void;
}) {
  const unplaced = useUnplaced();
  const put = usePutOnDay();
  const [floating, setFloating] = useState<{ item: Carried; point: Point } | undefined>(undefined);
  const [ghost, setGhost] = useState<Span | undefined>(undefined);
  /* the day of the month the row is over: outlined, as the hour it would stand in is */
  const [overDay, setOverDay] = useState<LocalDate | undefined>(undefined);
  const dwell = useRef<{ day: LocalDate; cancel: () => void } | undefined>(undefined);
  const latest = useRef({ day, onDay });
  useEffect(() => {
    latest.current = { day, onDay };
  });
  useEffect(() => () => dwell.current?.cancel(), []);

  const outside = useCarryOut<Carried>({
    onFloat: (next) => {
      setFloating(next);
      const landing = next === undefined ? undefined : landingAt(next.point);
      setGhost((was) => {
        const span = landing?.kind === "time" ? landing.span : undefined;
        return span?.start === was?.start && span?.end === was?.end ? was : span;
      });
      const over = landing?.kind === "day" ? landing.day : undefined;
      setOverDay(over);
      if (over === dwell.current?.day) return;
      dwell.current?.cancel();
      dwell.current =
        over === undefined || over === latest.current.day
          ? undefined
          : {
              day: over,
              cancel: afterDelay(DWELL, () => latest.current.onDay(over)),
            };
    },
    onDrop: (carried, point) => {
      const landing = landingAt(point);
      const item = unplaced.waiting?.find((each) => each.id === carried.id);
      if (landing === undefined || item === undefined) return;
      const at =
        landing.kind === "time"
          ? { start: toTime(landing.span.start), end: toTime(landing.span.end) }
          : undefined;
      void put.put(item, landing.kind === "day" ? landing.day : latest.current.day, at);
    },
  });
  return { outside, floating, ghost, overDay };
}
