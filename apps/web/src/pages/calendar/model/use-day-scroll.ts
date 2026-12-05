import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefCallback,
  type RefObject,
  type UIEvent,
} from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { DayView } from "~/shared/prefs/index.ts";
import { AXIS_TOP_ROOM, LABEL_LEAD, PASSED_LINE_PX } from "~/entities/plan-item/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** Where each day's scroll was left in each view, for as long as the app is open: the day comes back to it, from another tab too. */
const left = new Map<string, number>();

export interface DayScroll {
  /** The one scroll of the day: the list, or the band of what has no time and then the axis. */
  readonly ref: RefObject<HTMLDivElement | null>;
  /** The active timetable's untimed band. The list opens at the top and needs no measurement. */
  readonly band: RefCallback<HTMLDivElement>;
  /** The band has gone by over the top: a line of what is done in it stands there. */
  readonly passed: boolean;
  readonly onScroll: (event: UIEvent<HTMLDivElement>) => void;
  /** Tells the hook that the person is at the scroll (handlers of pointer, touch, wheel and key on it). */
  readonly gesture: () => void;
  /** Back to the head of the day, where the band is (what the line over the axis does). */
  readonly toBand: () => void;
}

const endOfBand = (band: HTMLDivElement | null): number =>
  band === null ? 0 : band.offsetTop + band.offsetHeight;

/**
 * The scroll of a day. In the list (`목록`, D100) it opens at the head. In the timetable the band and the axis are one
 * scroll, the band over the axis at its own height (nothing of it is cut: what it grows by is its own room), and the day
 * opens on the axis, past the band: the hour that holds `first` (an hour before now, before the first plan, or 8 in the
 * morning) is put under the top, with its label whole (`LABEL_LEAD`) and under the line that stands over the axis once
 * the band is gone by (`PASSED_LINE_PX`); the band is above, one scroll back, and its line says what is done in it. A day
 * with no plan at a time opens at the head instead, the band open and the axis under it (D87). It begins once the day is
 * read (`ready`), and at where it was left when the day was seen before in that view; another day of the strip, or the
 * other view, begins again. While the person has not touched it, what the band grows by when it is read (the routines
 * come after the plans) is taken off the scroll, so the hour does not move down.
 */
export function useDayScroll(
  date: LocalDate,
  view: DayView,
  ready: boolean,
  first: number,
  /** The day has no plan at a time: it opens at the head, on the band, and the axis is under it (D87). */
  atBand: boolean,
): DayScroll {
  /* the day in the view it is shown in: what is placed, and what is kept of where it was left */
  const at = `${view} ${date}`;
  const head = view === "list" || atBand;
  const ref = useRef<HTMLDivElement>(null);
  const currentBand = useRef<HTMLDivElement | null>(null);
  const bandEnd = useRef<number | undefined>(undefined);
  const readyAt = useRef<string | undefined>(undefined);
  const placed = useRef<string | undefined>(undefined);
  const touched = useRef(false);
  const opensAtBand = useRef(head);
  const [passed, setPassed] = useState(false);
  const reduce = useReducedMotion();

  /* Bind the observer to the node's lifetime without rendering again when the view changes. */
  const band = useCallback<RefCallback<HTMLDivElement>>((node) => {
    if (node === null) return undefined;
    currentBand.current = node;
    bandEnd.current = undefined;
    const watch =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            if (currentBand.current !== node) return;
            const before = bandEnd.current;
            const end = endOfBand(node);
            bandEnd.current = end;
            const element = ref.current;
            if (
              element !== null &&
              before !== undefined &&
              before !== end &&
              readyAt.current !== undefined &&
              placed.current === readyAt.current &&
              !touched.current &&
              !opensAtBand.current
            ) {
              element.scrollTop += end - before;
              setPassed(element.scrollTop >= end);
            }
          });
    watch?.observe(node, { box: "border-box" });
    return () => {
      watch?.disconnect();
      /* The previous face can detach after its replacement has attached. */
      if (currentBand.current !== node) return;
      currentBand.current = null;
      bandEnd.current = undefined;
    };
  }, []);

  useLayoutEffect(() => {
    readyAt.current = ready ? at : undefined;
    const element = ref.current;
    if (element === null || !ready || placed.current === at) return;
    placed.current = at;
    opensAtBand.current = head;
    touched.current = false;
    const axis = element.querySelector<HTMLElement>(
      ":scope [data-fade-active] [data-slot=time-axis]",
    );
    bandEnd.current = endOfBand(currentBand.current);
    const to = (axis?.offsetTop ?? 0) + AXIS_TOP_ROOM + first - PASSED_LINE_PX - LABEL_LEAD;
    element.scrollTop = head ? 0 : Math.max(0, to);
    const saved = left.get(at);
    if (saved !== undefined) element.scrollTop = saved;
    setPassed(view === "timetable" && element.scrollTop >= bandEnd.current);
  }, [at, view, ready, first, head]);

  /* the scroll is hidden while a row's page is the whole screen (under 600px) and its place goes with it: when it is drawn again it is put back where it was */
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === "undefined") return undefined;
    let shown = element.clientHeight > 0;
    const watch = new ResizeObserver(() => {
      const now = element.clientHeight > 0;
      const saved = left.get(at);
      if (now && !shown && saved !== undefined) element.scrollTop = saved;
      shown = now;
    });
    watch.observe(element);
    return () => watch.disconnect();
  }, [at]);

  const onScroll = (event: UIEvent<HTMLDivElement>): void => {
    if (placed.current !== at) return;
    const top = event.currentTarget.scrollTop;
    left.set(at, top);
    setPassed(view === "timetable" && top >= (bandEnd.current ?? 0));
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
