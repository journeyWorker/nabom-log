import { useRouter } from "@tanstack/react-router";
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
/** The height of a tile in a calendar that is chosen from, and of the window it is seen in. */
export const PICK_TILE = 72;
export const PICK_WINDOW = 412;
/** A horizontal move past this many px turns the month. */
const SWIPE = 56;

export interface MonthScroll {
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly strip: Strip;
  readonly tile: number;
  readonly span: { readonly first: number; readonly last: number };
  /** The month that has the most of the window. */
  readonly visible: YearMonth;
  readonly onScroll: () => void;
  readonly swipe: {
    readonly onPointerDown: (event: PointerEvent) => void;
    readonly onPointerUp: (event: PointerEvent) => void;
    readonly onPointerCancel: () => void;
    readonly onClickCapture: (event: { stopPropagation: () => void }) => void;
    readonly onWheel: () => void;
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
 */
export function useMonthScroll({
  fill,
  height,
  month,
  initialMonth,
  selectedDate,
  onVisibleMonth,
}: {
  readonly fill: boolean;
  readonly height: number | undefined;
  readonly month: YearMonth | undefined;
  readonly initialMonth: YearMonth | undefined;
  readonly selectedDate: LocalDate | undefined;
  readonly onVisibleMonth: ((month: YearMonth) => void) | undefined;
}): MonthScroll {
  const reduce = useReducedMotion() === true;
  const named = useRef(onVisibleMonth);
  named.current = onVisibleMonth;
  const scroller = useRef<HTMLDivElement>(null);
  const [base] = useState(() => baseMonth());
  const [measured, setMeasured] = useState(0);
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

  const [start] = useState(() =>
    indexOfMonth(strip, month ?? initialMonth ?? monthOf(selectedDate ?? todayOf())),
  );
  const [span, setSpan] = useState(() =>
    rangeAt(strip, strip.offsets[start] ?? 0, viewHeight, buffer),
  );
  const [visible, setVisible] = useState(start);
  const visibleRef = useRef(start);
  /* where the calendar is meant to stand: what the router's scroll restoration puts back (the position the address had, under another tile) is not it */
  const desired = useRef(strip.offsets[start] ?? 0);
  const touched = useRef(false);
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
    const read = (): void => setMeasured(element.clientHeight);
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  /* a new tile moves every month: the month that was in the window is put back at its top */
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    desired.current = strip.offsets[visibleRef.current] ?? 0;
    element.scrollTop = desired.current;
    draw(element.scrollTop);
  }, [strip, draw]);

  useEffect(() => {
    const element = scroller.current;
    if (element !== null) draw(element.scrollTop);
  }, [viewHeight, draw]);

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

  /* the router puts a scroll back at every navigation (`?m=` turning, a reload): the one it kept for the element is the old tile's or the page's before this one. The calendar stands where it was meant to, and a scroll that was on its way goes on */
  const router = useRouter({ warn: false });
  const standAt = useCallback((): void => {
    const element = scroller.current;
    if (element === null) return;
    const want = goingTo.current ?? desired.current;
    if (Math.abs(element.scrollTop - want) > 1) scrollToTop(want, goingTo.current !== undefined);
  }, [scrollToTop]);
  useEffect(() => {
    if (router === undefined || router === null || typeof router.subscribe !== "function")
      return undefined;
    return router.subscribe("onRendered", standAt);
  }, [router, standAt]);
  /* a calendar that is opened is put back where it is meant to be for a moment after the restoration of the page, until a hand is on it */
  useEffect(() => {
    const timers = [0, 60, 200, 500].map((wait) =>
      window.setTimeout(() => {
        if (!touched.current && goingTo.current === undefined) standAt();
      }, wait),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [standAt]);

  /* a month that was asked for is the month in the window at once, though the scroll to it takes a moment: the months it passes are not named */
  const moving = useRef(0);
  const stopped = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(stopped.current), []);
  const goTo = useCallback(
    (index: number, smooth: boolean): void => {
      const target = Math.min(stripRef.current.weeks.length - 1, Math.max(0, index));
      if (target !== visibleRef.current) {
        visibleRef.current = target;
        setVisible(target);
        named.current?.(monthAt(stripRef.current, target));
      }
      moving.current = Date.now() + (smooth ? 500 : 50);
      goingTo.current = stripRef.current.offsets[target] ?? 0;
      desired.current = goingTo.current;
      scrollToTop(stripRef.current.offsets[target] ?? 0, smooth);
    },
    [scrollToTop],
  );

  const onScroll = useCallback((): void => {
    const element = scroller.current;
    if (element === null) return;
    draw(element.scrollTop);
    if (goingTo.current === undefined) desired.current = element.scrollTop;
    if (goingTo.current !== undefined) {
      window.clearTimeout(stopped.current);
      stopped.current = window.setTimeout(() => {
        const target = goingTo.current;
        goingTo.current = undefined;
        const now = scroller.current;
        if (target !== undefined && now !== null && Math.abs(now.scrollTop - target) > 1)
          now.scrollTop = target;
        desired.current = target ?? desired.current;
      }, 120);
    }
    if (Date.now() < moving.current) return;
    const index = visibleIndex(stripRef.current, element.scrollTop, heightRef.current);
    if (index === visibleRef.current) return;
    visibleRef.current = index;
    setVisible(index);
    named.current?.(monthAt(stripRef.current, index));
  }, [draw]);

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
    onWheel: (): void => {
      touched.current = true;
    },
    onPointerDown: (event: PointerEvent): void => {
      touched.current = true;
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
    },
    [draw],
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
    span,
    visible: monthAt(strip, visible),
    onScroll,
    swipe,
    step,
    today,
    reveal,
    isDrawn,
  };
}
