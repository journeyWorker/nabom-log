import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
  type WheelEvent,
} from "react";
import { cubicBezier } from "motion/react";
import { monthOf, todayOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import { TILE_GAP } from "~/shared/ui/index.ts";
import {
  LABEL_PX,
  MONTH_PAD_PX,
  baseMonth,
  indexOfMonth,
  monthAt,
  monthTop,
  rangeAt,
  rowOffset,
  stripOf,
  visibleIndex,
  type Strip,
} from "./months.ts";
import { DURATIONS, EASES, useReducedMotion } from "~/shared/ui/motion/index.ts";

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
/** A month this near to the one in the window is slid to; one that is farther is gone to at once. */
const NEAR = 2;
const SLIDE_MS = DURATIONS.base * 1000;
const slide = cubicBezier(...EASES.enter);
/** The frames a window that does not stay at its month is put back there for: one with no height of its own yet has one within these. */
const HOLD_FRAMES = 60;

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
  /** The person's hand on the window: it ends a move that is on its way, and a swipe across turns the month. */
  readonly hand: {
    readonly onWheel: (event: WheelEvent) => void;
    readonly onPointerDown: (event: PointerEvent) => void;
    readonly onPointerUp: (event: PointerEvent) => void;
    readonly onPointerCancel: () => void;
    readonly onClickCapture: (event: { stopPropagation: () => void }) => void;
  };
  /** The person scrolls the window by a key: a move that is on its way ends where it is. */
  readonly takeOver: () => void;
  /** A month on (`1`) or back (`-1`) from the one named (the one a move is on its way to), and the month that is. */
  readonly step: (by: number) => YearMonth;
  /** The month asked for, unless it is the one named. */
  readonly show: (month: YearMonth) => void;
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
 * A move to a month is the app's own, frame by frame, and never `scrollTo({ behavior: "smooth" })`. Chrome runs that one
 * off the main thread: a page that is busy hears nothing of it for a while, cannot tell whether it has ended, and what it
 * writes to `scrollTop` meanwhile has the part it has not heard of added to it, so the window goes past the month. Until
 * the window stands at its month the move is not over and the months that go by are not named; the person's hand (a
 * finger, the wheel, a key) ends it where it is, and another month asked for goes on from there.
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
  const reduce = useReducedMotion();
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
  const reduceRef = useRef(reduce);
  reduceRef.current = reduce;
  const buffer = viewHeight / 2;

  const [start] = useState(() => indexOfMonth(strip, month ?? monthOf(openDay ?? todayOf())));
  const [openTop] = useState(() =>
    openDay === undefined ? monthTop(strip, start) : rowOffset(strip, openDay),
  );
  /* where the window was opened, or a finger stopped it, while it has not been moved from there: the head keeps the month it names */
  const opened = useRef<number | undefined>(openDay === undefined ? undefined : openTop);
  const [span, setSpan] = useState(() => rangeAt(strip, openTop, viewHeight, buffer));
  const [reading, setReading] = useState(() => rangeAt(strip, openTop, viewHeight, buffer));
  const readingRef = useRef(reading);
  readingRef.current = reading;
  const settling = useRef<number | undefined>(undefined);
  /* a move to a month that is on its way: `stop` ends it where it is */
  const moving = useRef<{ readonly slides: boolean; readonly stop: () => void } | undefined>(
    undefined,
  );
  useEffect(
    () => () => {
      window.clearTimeout(settling.current);
      moving.current?.stop();
    },
    [],
  );
  /* the months drawn when the scroll has not moved for a moment are the months that are read: a fling that crosses a year asks for the months it ends on, and one that is scrolled slowly finds the next month read already */
  const settle = useCallback((): void => {
    window.clearTimeout(settling.current);
    settling.current = window.setTimeout(() => {
      const element = scroller.current;
      if (element === null || moving.current !== undefined) return;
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
  const spanRef = useRef(span);
  spanRef.current = span;

  const drawRange = useCallback((first: number, last: number): void => {
    if (first === spanRef.current.first && last === spanRef.current.last) return;
    spanRef.current = { first, last };
    setSpan(spanRef.current);
  }, []);
  const draw = useCallback(
    (top: number): void => {
      const { first, last } = rangeAt(
        stripRef.current,
        top,
        heightRef.current,
        heightRef.current / 2,
      );
      drawRange(first, last);
    },
    [drawRange],
  );

  const name = useCallback((index: number): void => {
    if (index === visibleRef.current) return;
    visibleRef.current = index;
    setVisible(index);
    named.current?.(monthAt(stripRef.current, index));
  }, []);

  /* where the person has the window: the months drawn there, the one named, and (once it rests) the ones read */
  const follow = useCallback((): void => {
    const element = scroller.current;
    if (element === null) return;
    draw(element.scrollTop);
    settle();
    /* the window still stands where it was opened: the month named is kept */
    if (opened.current !== undefined && Math.abs(element.scrollTop - opened.current) <= 1) return;
    opened.current = undefined;
    name(visibleIndex(stripRef.current, element.scrollTop, heightRef.current));
  }, [draw, settle, name]);

  /* takes the window to `top`, slid or at once. It is there when two frames in a row find it there: a scroll the browser had not told of yet (the wheel's, a fling's) can still take it away, and it is put back */
  const moveTo = useCallback(
    (top: number, slides: boolean): void => {
      const element = scroller.current;
      if (element === null) return;
      moving.current?.stop();
      window.clearTimeout(settling.current);
      const from = element.scrollTop;
      const there = rangeAt(stripRef.current, top, heightRef.current, heightRef.current / 2);
      if (slides) {
        /* every month on the way is drawn once, before it moves */
        const here = rangeAt(stripRef.current, from, heightRef.current, heightRef.current / 2);
        drawRange(Math.min(here.first, there.first), Math.max(here.last, there.last));
      } else {
        drawRange(there.first, there.last);
        element.scrollTop = top;
      }
      const begun = performance.now();
      let arrived = !slides;
      let stood = 0;
      let held = 0;
      const next = (now: number): void => {
        if (arrived) {
          stood = Math.abs(element.scrollTop - top) <= 1 ? stood + 1 : 0;
          held += 1;
          if (stood === 2) {
            moving.current = undefined;
            draw(element.scrollTop);
            settle();
            return;
          }
          if (held > HOLD_FRAMES) {
            moving.current = undefined;
            /* it cannot stand there: the month named is the one it stands at, unless it is not laid out and stands nowhere */
            if (element.clientHeight > 0) follow();
            return;
          }
        }
        /* a frame can be told a time just before the press it follows */
        const gone = Math.min(1, Math.max(0, (now - begun) / SLIDE_MS));
        arrived ||= gone === 1;
        element.scrollTop = arrived ? top : from + (top - from) * slide(gone);
        frame = requestAnimationFrame(next);
      };
      let frame = requestAnimationFrame(next);
      moving.current = {
        slides,
        stop: () => {
          cancelAnimationFrame(frame);
          moving.current = undefined;
        },
      };
    },
    [draw, drawRange, settle, follow],
  );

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

  /* a new tile moves every month: the month that was in the window is put back at its top (or the window stands where it was opened) */
  useLayoutEffect(() => {
    moveTo(opened.current ?? monthTop(strip, visibleRef.current), false);
  }, [strip, moveTo]);

  useEffect(() => {
    const element = scroller.current;
    if (element !== null && moving.current === undefined) draw(element.scrollTop);
    settle();
  }, [viewHeight, draw, settle]);

  /* a finger stopped a move, and has not said yet what it came for: the month named is kept until it has, so a swipe counts from it */
  const stopped = useRef(false);
  /* a month that was asked for is the month named at once, though the window takes a moment to get there */
  const goTo = useCallback(
    (index: number): void => {
      const target = Math.min(stripRef.current.weeks.length - 1, Math.max(0, index));
      opened.current = undefined;
      stopped.current = false;
      name(target);
      const from = visibleIndex(
        stripRef.current,
        scroller.current?.scrollTop ?? 0,
        heightRef.current,
      );
      moveTo(
        monthTop(stripRef.current, target),
        !reduceRef.current && Math.abs(target - from) <= NEAR,
      );
    },
    [moveTo, name],
  );

  const onScroll = useCallback((): void => {
    if (moving.current === undefined) follow();
  }, [follow]);

  const takeOver = useCallback((): void => {
    if (moving.current === undefined) return;
    moving.current.stop();
    follow();
  }, [follow]);

  const show = useCallback(
    (asked: YearMonth): void => {
      const index = indexOfMonth(stripRef.current, asked);
      if (index !== visibleRef.current) goTo(index);
    },
    [goTo],
  );
  /* the month the calendar is given is gone to when it changes */
  useEffect(() => {
    if (month !== undefined) show(month);
  }, [month, show]);

  const origin = useRef<{ x: number; y: number } | undefined>(undefined);
  /* the press has done its work (it stopped a slide, or turned a month): the day it ends on is not pressed */
  const spent = useRef(false);
  const letGo = (): void => {
    origin.current = undefined;
    if (!stopped.current) return;
    stopped.current = false;
    opened.current = undefined;
    follow();
  };
  const hand = {
    /* a wheel turned across, or a pinch, scrolls no month */
    onWheel: (event: WheelEvent): void => {
      if (event.deltaY !== 0 && !event.ctrlKey) takeOver();
    },
    onPointerDown: (event: PointerEvent): void => {
      const byMouse = event.pointerType === "mouse";
      const slides = moving.current?.slides === true;
      origin.current = byMouse ? undefined : { x: event.clientX, y: event.clientY };
      spent.current = slides;
      if (byMouse || !slides) {
        takeOver();
        return;
      }
      moving.current?.stop();
      stopped.current = true;
      opened.current = scroller.current?.scrollTop;
    },
    onPointerUp: (event: PointerEvent): void => {
      const from = origin.current;
      const across = from === undefined ? 0 : event.clientX - from.x;
      const down = from === undefined ? 0 : event.clientY - from.y;
      if (Math.abs(across) < SWIPE || Math.abs(across) <= Math.abs(down)) {
        letGo();
        return;
      }
      origin.current = undefined;
      spent.current = true;
      goTo(visibleRef.current + (across < 0 ? 1 : -1));
    },
    /* the browser scrolls with the finger from here on */
    onPointerCancel: (): void => {
      spent.current = false;
      letGo();
    },
    onClickCapture: (event: { stopPropagation: () => void }): void => {
      if (!spent.current) return;
      spent.current = false;
      event.stopPropagation();
    },
  };

  const reveal = useCallback(
    (date: LocalDate): void => {
      const element = scroller.current;
      if (element === null) return;
      moving.current?.stop();
      const top = rowOffset(stripRef.current, date);
      const bottom = top + stripRef.current.tile;
      if (top < element.scrollTop) element.scrollTop = top - LABEL_PX;
      else if (bottom > element.scrollTop + heightRef.current)
        element.scrollTop = bottom - heightRef.current;
      follow();
    },
    [follow],
  );

  const step = useCallback(
    (by: number): YearMonth => {
      goTo(visibleRef.current + by);
      return monthAt(stripRef.current, visibleRef.current);
    },
    [goTo],
  );
  const today = useCallback(
    (): void => goTo(indexOfMonth(stripRef.current, monthOf(todayOf()))),
    [goTo],
  );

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
    hand,
    takeOver,
    step,
    show,
    today,
    reveal,
    isDrawn,
  };
}
