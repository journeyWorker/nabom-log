import { useReducedMotion } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { monthOf, todayOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import { TILE_GAP } from "~/shared/ui/index.ts";
import {
  LABEL_PX,
  MONTH_PAD_PX,
  baseMonth,
  indexOfMonth,
  monthAt,
  rangeAt,
  rowOffset,
  stripOf,
  visibleIndex,
  type Strip,
} from "./months.ts";

/** A day tile in the calendar tab is never lower than this: when the window is shorter the calendar is scrolled (D58). */
export const TILE_FLOOR = 96;
/**
 * The height of a tile in a calendar that is chosen from, and of the window it is seen in: five weeks and the room under them,
 * so a window opened at a week ends at a month's end with the next month's name out of it, or shows that name with more than
 * half of its first week (75px a week: the window is 5 + 75n), and never a month's name alone at its foot.
 */
export const PICK_TILE = 72;
export const PICK_WINDOW = 380;
/** The scroll has stopped when it has not moved for this long: only then are the months in the window asked of the server. */
const SETTLED_MS = 160;
/** A horizontal move past this many px turns the month. */
const SWIPE = 56;

export interface MonthScroll {
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly strip: Strip;
  readonly tile: number;
  /** The width of a tile in px, from the width of the window (0 while it is not measured): every month has the same. */
  readonly tileWidth: number;
  readonly span: { readonly first: number; readonly last: number };
  /** The months drawn where the scroll stopped, the window and its buffer (the ones asked of the server): never a month that went by in a fling. */
  readonly reading: { readonly first: number; readonly last: number };
  /** The month that has the most of the window. */
  readonly visible: YearMonth;
  readonly onScroll: () => void;
  readonly swipe: {
    readonly onPointerDown: (event: PointerEvent) => void;
    readonly onPointerUp: (event: PointerEvent) => void;
    readonly onPointerCancel: () => void;
    readonly onClickCapture: (event: { stopPropagation: () => void }) => void;
  };
  /** A month on (`1`) or back (`-1`) from the one in the window: it moves there, softly for a step. */
  readonly step: (by: number) => void;
  /** This month: soft when it is near, at once when it is far. */
  readonly today: () => void;
  /** Scrolls so that the day's row is in the window (draws the months around it first). */
  readonly reveal: (date: LocalDate) => void;
  readonly isDrawn: (date: LocalDate) => boolean;
}

/**
 * Where the months stand in the scroll: the months are one tall strip, only the ones near the window are drawn, the month
 * with most of the window is the one the head names, a month asked for is scrolled to, and a swipe across turns one.
 * In `fill` the tile is the height that puts five weeks in the window (96px at the least).
 *
 * A calendar that is chosen from (`openDay`) opens with the week of that day at the top of the window, so the weeks
 * after it are in sight: on the last days of a month the next month's first week is there, not a month of days that
 * cannot be chosen. The head names that day's month until the window is moved.
 */
export function useMonthScroll({
  fill,
  height,
  month,
  openDay,
  onVisibleMonth,
}: {
  readonly fill: boolean;
  readonly height: number | undefined;
  readonly month: YearMonth | undefined;
  /** The day whose week is at the top of the window when the calendar opens; none to open at the top of a month. */
  readonly openDay: LocalDate | undefined;
  readonly onVisibleMonth: ((month: YearMonth) => void) | undefined;
}): MonthScroll {
  const reduce = useReducedMotion() === true;
  const named = useRef(onVisibleMonth);
  named.current = onVisibleMonth;
  const scroller = useRef<HTMLDivElement>(null);
  const [base] = useState(() => baseMonth());
  const [measured, setMeasured] = useState(0);
  /* the window's width, read with its height: a month that comes in is drawn with its tiles' width at once, not again after */
  const [across, setAcross] = useState(0);
  const fallback = fill
    ? Math.max(480, ((typeof window === "undefined" ? 0 : window.innerHeight) || 800) - 160)
    : (height ?? PICK_WINDOW);
  const viewHeight = measured > 0 ? measured : fallback;
  const tile = fill
    ? Math.max(TILE_FLOOR, Math.floor((viewHeight - LABEL_PX - MONTH_PAD_PX - 4 * TILE_GAP) / 5))
    : PICK_TILE;
  const strip = useMemo(() => stripOf(base, tile), [base, tile]);
  const stripRef = useRef(strip);
  stripRef.current = strip;
  const heightRef = useRef(viewHeight);
  heightRef.current = viewHeight;
  const buffer = viewHeight / 2;

  const [start] = useState(() => indexOfMonth(strip, month ?? monthOf(openDay ?? todayOf())));
  const [openTop] = useState(() =>
    openDay === undefined ? (strip.offsets[start] ?? 0) : rowOffset(strip, openDay),
  );
  /* where the window was opened, while it has not been moved from there: the head keeps the opened day's month */
  const opened = useRef<number | undefined>(openDay === undefined ? undefined : openTop);
  const [span, setSpan] = useState(() => rangeAt(strip, openTop, viewHeight, buffer));
  const [reading, setReading] = useState(() => rangeAt(strip, openTop, viewHeight, buffer));
  const readingRef = useRef(reading);
  readingRef.current = reading;
  const settling = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settling.current), []);
  /* the months drawn when the scroll has not moved for a moment are the months that are read: a fling that crosses a year asks for the months it ends on, and one that is scrolled slowly finds the next month read already */
  const settle = useCallback((): void => {
    window.clearTimeout(settling.current);
    settling.current = window.setTimeout(() => {
      const element = scroller.current;
      if (element === null) return;
      const next = rangeAt(
        stripRef.current,
        element.scrollTop,
        heightRef.current,
        heightRef.current / 2,
      );
      if (next.first !== readingRef.current.first || next.last !== readingRef.current.last)
        setReading(next);
    }, SETTLED_MS);
  }, []);
  const [visible, setVisible] = useState(start);
  const visibleRef = useRef(start);
  /* where a scroll that was asked for is going: a scroll that is stopped on its way (the address changing under it, a new frame) is taken the rest of the way */
  const goingTo = useRef<number | undefined>(undefined);
  const spanRef = useRef(span);
  spanRef.current = span;

  const draw = useCallback((top: number): void => {
    const next = rangeAt(stripRef.current, top, heightRef.current, heightRef.current / 2);
    if (next.first !== spanRef.current.first || next.last !== spanRef.current.last) {
      spanRef.current = next;
      setSpan(next);
    }
  }, []);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return undefined;
    const read = (): void => {
      setMeasured(element.clientHeight);
      setAcross(element.clientWidth);
    };
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  /* a new tile moves every month: the month that was in the window is put back at its top (or the window stands where it was opened). A scroller that is not laid out yet (it has no height of its own for a frame or two, and the browser keeps a scroll to what there is) takes it at the next frame, until it stands there */
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return undefined;
    const top = opened.current ?? strip.offsets[visibleRef.current] ?? 0;
    element.scrollTop = top;
    draw(element.scrollTop);
    settle();
    if (Math.abs(element.scrollTop - top) <= 1) return undefined;
    let frames = 0;
    let frame = 0;
    const again = (): void => {
      element.scrollTop = top;
      draw(element.scrollTop);
      frames += 1;
      if (Math.abs(element.scrollTop - top) > 1 && frames < 60)
        frame = requestAnimationFrame(again);
    };
    frame = requestAnimationFrame(again);
    return () => cancelAnimationFrame(frame);
  }, [strip, draw, settle]);

  useEffect(() => {
    const element = scroller.current;
    if (element !== null) draw(element.scrollTop);
    settle();
  }, [viewHeight, draw, settle]);

  const scrollToTop = useCallback(
    (top: number, smooth: boolean): void => {
      const element = scroller.current;
      if (element === null) return;
      draw(top);
      if (typeof element.scrollTo === "function")
        element.scrollTo({ top, behavior: smooth && !reduce ? "smooth" : "auto" });
      else element.scrollTop = top;
    },
    [reduce, draw],
  );

  /* a month that was asked for is the month in the window at once, though the scroll to it takes a moment: the months it passes are not named */
  const moving = useRef(0);
  const stopped = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(stopped.current), []);
  const goTo = useCallback(
    (index: number, smooth: boolean): void => {
      const target = Math.min(stripRef.current.weeks.length - 1, Math.max(0, index));
      opened.current = undefined;
      if (target !== visibleRef.current) {
        visibleRef.current = target;
        setVisible(target);
        named.current?.(monthAt(stripRef.current, target));
      }
      moving.current = Date.now() + (smooth ? 500 : 50);
      goingTo.current = stripRef.current.offsets[target] ?? 0;
      scrollToTop(stripRef.current.offsets[target] ?? 0, smooth);
      settle();
    },
    [scrollToTop, settle],
  );

  const onScroll = useCallback((): void => {
    const element = scroller.current;
    if (element === null) return;
    draw(element.scrollTop);
    settle();
    if (goingTo.current !== undefined) {
      window.clearTimeout(stopped.current);
      stopped.current = window.setTimeout(() => {
        const target = goingTo.current;
        goingTo.current = undefined;
        const now = scroller.current;
        if (target !== undefined && now !== null && Math.abs(now.scrollTop - target) > 1)
          now.scrollTop = target;
      }, 120);
    }
    if (Date.now() < moving.current) return;
    /* the window still stands where it was opened: the opened day's month is the one named */
    if (opened.current !== undefined && Math.abs(element.scrollTop - opened.current) <= 1) return;
    opened.current = undefined;
    const index = visibleIndex(stripRef.current, element.scrollTop, heightRef.current);
    if (index === visibleRef.current) return;
    visibleRef.current = index;
    setVisible(index);
    named.current?.(monthAt(stripRef.current, index));
  }, [draw, settle]);

  /* a month that is asked for (a button, the month picker, an address) is scrolled to; the month the person scrolled to is not asked again */
  useEffect(() => {
    if (month === undefined) return;
    const index = indexOfMonth(stripRef.current, month);
    if (index === visibleRef.current) return;
    goTo(index, Math.abs(index - visibleRef.current) <= 2);
  }, [month, goTo]);

  const origin = useRef<{ x: number; y: number } | undefined>(undefined);
  const swiped = useRef(false);
  const swipe = {
    onPointerDown: (event: PointerEvent): void => {
      origin.current =
        event.pointerType === "mouse" ? undefined : { x: event.clientX, y: event.clientY };
      swiped.current = false;
    },
    onPointerUp: (event: PointerEvent): void => {
      const from = origin.current;
      origin.current = undefined;
      if (from === undefined) return;
      const across = event.clientX - from.x;
      const down = event.clientY - from.y;
      if (Math.abs(across) < SWIPE || Math.abs(across) <= Math.abs(down)) return;
      swiped.current = true;
      goTo(visibleRef.current + (across < 0 ? 1 : -1), true);
    },
    onPointerCancel: (): void => {
      origin.current = undefined;
    },
    /* the finger that turned a month did not press the day it ended on */
    onClickCapture: (event: { stopPropagation: () => void }): void => {
      if (!swiped.current) return;
      swiped.current = false;
      event.stopPropagation();
    },
  };

  const reveal = useCallback(
    (date: LocalDate): void => {
      const element = scroller.current;
      if (element === null) return;
      const top = rowOffset(stripRef.current, date);
      const bottom = top + stripRef.current.tile;
      if (top < element.scrollTop) element.scrollTop = top - LABEL_PX;
      else if (bottom > element.scrollTop + heightRef.current)
        element.scrollTop = bottom - heightRef.current;
      draw(element.scrollTop);
      settle();
    },
    [draw, settle],
  );

  const step = useCallback((by: number): void => goTo(visibleRef.current + by, true), [goTo]);
  const today = useCallback((): void => {
    const index = indexOfMonth(stripRef.current, monthOf(todayOf()));
    goTo(index, Math.abs(index - visibleRef.current) <= 2);
  }, [goTo]);

  const isDrawn = (date: LocalDate): boolean => {
    const index = indexOfMonth(strip, monthOf(date));
    return index >= span.first && index <= span.last;
  };

  return {
    scroller,
    strip,
    tile,
    /* seven tiles and six gaps inside the 2px sides of the month's tiles (`MonthTiles`) */
    tileWidth: across > 0 ? (across - 4 - 6 * TILE_GAP) / 7 : 0,
    span,
    reading,
    visible: monthAt(strip, visible),
    onScroll,
    swipe,
    step,
    today,
    reveal,
    isDrawn,
  };
}
