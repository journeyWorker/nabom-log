import { useEffect, useLayoutEffect, useRef, useState, type RefObject, type UIEvent } from "react";
import { useReducedMotion } from "motion/react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { AXIS_TOP_ROOM, LABEL_LEAD, PASSED_LINE_PX } from "~/entities/plan-item/index.ts";

/** Where each day's scroll was left, for as long as the app is open: the day comes back to it, from another tab too. */
const left = new Map<LocalDate, number>();

export interface DayScroll {
  /** The one scroll of the day: the band of what has no time, then the axis. */
  readonly ref: RefObject<HTMLDivElement | null>;
  /** The band (the element that holds the routines, the plans with no time and the line that writes one). */
  readonly band: RefObject<HTMLDivElement | null>;
  /** The band has gone by over the top: a line of what is done in it stands there. */
  readonly passed: boolean;
  readonly onScroll: (event: UIEvent<HTMLDivElement>) => void;
  /** Tells the hook that the person is at the scroll (handlers of pointer, touch, wheel and key on it). */
  readonly gesture: () => void;
  /** Back to the head of the day, where the band is (what the line over the axis does). */
  readonly toBand: () => void;
}

/**
 * The scroll of a day: the band and the axis are one scroll, the band over the axis at its own height (nothing of it is
 * cut: what it grows by is its own room). The day opens on the axis, past the band: the hour that holds `first` (an hour
 * before now, before the first plan, or 8 in the morning) is put under the top, with its label whole (`LABEL_LEAD`) and
 * under the line that stands over the axis once the band is gone by (`PASSED_LINE_PX`); the band is above, one scroll
 * back, and its line says what is done in it. A day with no plan at a time opens at the head instead, the band open and
 * the axis under it (D87). It begins once the day is read (`ready`), and at where it was left when the
 * day was seen before; another day of the strip begins again. While the person has not touched it, what the band grows
 * by when it is read (the routines come after the plans) is taken off the scroll, so the hour does not move down.
 */
export function useDayScroll(
  date: LocalDate,
  ready: boolean,
  first: number,
  /** The day has no plan at a time: it opens at the head, on the band, and the axis is under it (D87). */
  atBand: boolean,
): DayScroll {
  const ref = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const placed = useRef<LocalDate | undefined>(undefined);
  const touched = useRef(false);
  const bandEnd = useRef(0);
  const opensAtBand = useRef(atBand);
  const [passed, setPassed] = useState(false);
  const reduce = useReducedMotion() === true;

  const endOfBand = (): number =>
    band.current === null ? 0 : band.current.offsetTop + band.current.offsetHeight;

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null || !ready || placed.current === date) return;
    placed.current = date;
    opensAtBand.current = atBand;
    touched.current = false;
    const axis = element.querySelector<HTMLElement>("[data-slot=time-axis]");
    bandEnd.current = endOfBand();
    const at = (axis?.offsetTop ?? 0) + AXIS_TOP_ROOM + first - PASSED_LINE_PX - LABEL_LEAD;
    element.scrollTop = atBand ? 0 : Math.max(0, at);
    const saved = left.get(date);
    if (saved !== undefined) element.scrollTop = saved;
    setPassed(element.scrollTop >= bandEnd.current);
  }, [date, ready, first, atBand]);

  /* the band grows or shrinks as what it holds is read: before the person has touched the scroll the hour stays where it was put */
  useEffect(() => {
    const element = ref.current;
    const watched = band.current;
    if (element === null || watched === null || typeof ResizeObserver === "undefined")
      return undefined;
    const watch = new ResizeObserver(() => {
      const end = endOfBand();
      const by = end - bandEnd.current;
      bandEnd.current = end;
      if (by !== 0 && !touched.current && placed.current === date && !opensAtBand.current) {
        element.scrollTop += by;
        setPassed(element.scrollTop >= end);
      }
    });
    watch.observe(watched);
    return () => watch.disconnect();
  }, [date]);

  /* the scroll is hidden while a row's page is the whole screen (under 600px) and its place goes with it: when it is drawn again it is put back where it was */
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === "undefined") return undefined;
    let shown = element.clientHeight > 0;
    const watch = new ResizeObserver(() => {
      const now = element.clientHeight > 0;
      const saved = left.get(date);
      if (now && !shown && saved !== undefined) element.scrollTop = saved;
      shown = now;
    });
    watch.observe(element);
    return () => watch.disconnect();
  }, [date]);

  const onScroll = (event: UIEvent<HTMLDivElement>): void => {
    if (placed.current !== date) return;
    const top = event.currentTarget.scrollTop;
    left.set(date, top);
    setPassed(top >= bandEnd.current);
  };
  const toBand = (): void => {
    touched.current = true;
    ref.current?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  const gesture = (): void => {
    touched.current = true;
  };
  return { ref, band, passed, onScroll, gesture, toBand };
}
