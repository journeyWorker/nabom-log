import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefCallback,
  type RefObject,
} from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import {
  dayPlaceKey,
  leaveDayAt,
  onDayToTop,
  placeOfDay,
  type DayPlace,
} from "~/shared/lib/day-place.ts";
import type { DayView } from "~/shared/prefs/index.ts";
import { AXIS_TOP_ROOM, LABEL_LEAD, PASSED_LINE_PX } from "~/entities/plan-item/index.ts";
import { DURATIONS, useReducedMotion } from "~/shared/ui/motion/index.ts";
import { AXIS, anchorIn, topAt, topIn } from "./day-anchor.ts";
import type { DayArrangement } from "./use-day-arrangement.ts";

type Box = RefObject<HTMLDivElement | null>;

export interface DayScroll {
  /** The day's three boxes, one in the other; the one that scrolls is the arrangement's. */
  readonly boxes: Readonly<Record<DayArrangement, Box>>;
  /** The date line, and all that stands with it over the day's rows. */
  readonly dateLine: Box;
  readonly over: Box;
  /** Room under the day's end, for a head that stays where the view was pressed over a day shorter than that. */
  readonly room: Box;
  /** The timetable's band of what has no time, while it is open. */
  readonly band: RefCallback<HTMLDivElement>;
  /** The band (or its line) has gone by over the top: a line of what is left in it stands there. */
  readonly passed: boolean;
  /** The date line has gone by over the top. */
  readonly datePassed: boolean;
  /** Something of the day is under the head. */
  readonly scrolled: boolean;
  /**
   * The band is one line under the head, and the head lies over the hours before the first sight, this many px of the axis:
   * the timetable was asked for by a press in the head, which stays where it was pressed. `undefined`: the band is open.
   */
  readonly fold: number | undefined;
  /** What of the scroll stands over the date line (the week's days, where they scroll too): the head is held under it. */
  readonly above: number;
  /** How far the top of the scroll is covered while it is folded: what takes the focus is brought clear of it. */
  readonly covered: number;
  /** The view was changed by a press on this day before it was read: its head is on the screen and stays. */
  readonly headStands: boolean;
  readonly onScroll: () => void;
  /** Tells the hook that the person is at the scroll (handlers of pointer, touch, wheel and key on it). */
  readonly gesture: () => void;
  /** Called as the other view is pressed, with it, before it is drawn: the head stays where it is. */
  readonly pressView: (next: DayView) => void;
  /** To the band (what its line does, under the head and over the axis). */
  readonly toBand: () => void;
  /** Opens the band where it is, for something to be put in it. */
  readonly openBand: () => void;
  /** Back to the head of the day. */
  readonly toTop: () => void;
}

/** Where the scroll is put, with the fold it is put in: the fold is drawn first, then the scroll goes there, before a paint. */
interface Placing extends Partial<Pick<DayPlace, "top" | "anchor">> {
  readonly fold: number | undefined;
  /** The head is held where it was even over a day that ends sooner. */
  readonly holds?: boolean;
  /** Then the band is opened: under the head in 200ms, or (it had gone by) scrolled to. */
  readonly opens?: "here" | "there";
}

/** How long the scroll has stood before what is first in it is looked for. */
const STANDS_MS = 120;

/**
 * The scroll of a day. In the list (`목록`, D100) it opens at the head. In the timetable the band and the axis are one
 * scroll, the band over the axis at its own height (nothing of it is cut: what it grows by is its own room), and the day
 * opens on the axis, past the band: the hour that holds `first` (an hour before now, before the first plan, or 8 in the
 * morning) is put under the top, with its label whole (`LABEL_LEAD`) and under the line that stands over the axis once
 * the band is gone by (`PASSED_LINE_PX`); the band is above, one scroll back, and its line says what is done in it. A day
 * with no plan at a time opens at the head instead, the band open and the axis under it (D87). It begins once the day is
 * read (`ready`), and at where it was left when the person comes back to the day (`day-place.ts`).
 *
 * Where the head scrolls with the day (`phone`, `wide`), the other view pressed in it leaves it where it was pressed: the
 * timetable of a day with a plan at a time has its band folded to a line under the head and the first sight under that
 * (`fold`), and only what is under the head changes. What is wholly over the top and grows or shrinks there (the routines
 * come after the plans) is taken off the scroll, so nothing that is seen moves. A window that is folded or unfolded has
 * another box scroll: what stood first stands first in it.
 */
export function useDayScroll({
  date,
  view,
  ready,
  first,
  atBand,
  arrangement,
  beside,
}: {
  readonly date: LocalDate;
  readonly view: DayView;
  /** The day is read: it can be put in its place. */
  readonly ready: boolean;
  /** The first sight of the axis, in px from its first hour. */
  readonly first: number;
  /** The day has no plan at a time: it opens at the head, on the band, and the axis is under it (D87). */
  readonly atBand: boolean;
  readonly arrangement: DayArrangement;
  /** The day stands beside the calendar. */
  readonly beside: boolean;
}): DayScroll {
  /* the day in the view it is shown in: what is placed, and what is kept of where it was left */
  const at = dayPlaceKey(view, date, beside);
  const head = view === "list" || atBand;
  /* from the axis's top to what is put under the line over it */
  const lead = AXIS_TOP_ROOM + first - LABEL_LEAD;
  const phone = useRef<HTMLDivElement>(null);
  const wide = useRef<HTMLDivElement>(null);
  const asIs = useRef<HTMLDivElement>(null);
  const boxes = { phone, wide, asIs };
  const box = boxes[arrangement];
  const dateLine = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const currentBand = useRef<HTMLDivElement | null>(null);
  const placed = useRef<string | undefined>(undefined);
  const seen = useRef<string | undefined>(undefined);
  const touched = useRef(false);
  /* how tall what stands over the hours was when the scroll was last put where it is */
  const heights = useRef(new WeakMap<HTMLElement, number>());
  const opensAtBand = useRef(head);
  const stands = useRef<number | undefined>(undefined);
  /* the view pressed in the head: how much of the head had gone by then, and where the body stood */
  const pressed = useRef<{ readonly gone: number; readonly body: number } | undefined>(undefined);
  const [pressedOn, setPressedOn] = useState<LocalDate>();
  if (pressedOn !== undefined && pressedOn !== date) setPressedOn(undefined);
  const [passed, setPassed] = useState(false);
  const [datePassed, setDatePassed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [above, setAbove] = useState(0);
  const [covered, setCovered] = useState(0);
  const [placing, setPlacing] = useState<Placing>({ fold: undefined });
  const { fold } = placing;
  const reduce = useReducedMotion();

  const look = (element: HTMLElement): void => {
    const top = element.getBoundingClientRect().top;
    const line = element.querySelector("[data-slot=band-line]");
    const band = currentBand.current;
    setPassed(
      view === "timetable" &&
        (line !== null
          ? line.getBoundingClientRect().top < top
          : band !== null && band.getBoundingClientRect().bottom <= top),
    );
    setScrolled(element.scrollTop > (fold ?? 0));
  };
  const dateGone = (element: HTMLElement): boolean => {
    const line = dateLine.current?.getBoundingClientRect();
    return (
      line !== undefined &&
      line.height > 0 &&
      line.bottom <= element.getBoundingClientRect().top + 0.5
    );
  };
  const leave = (element: HTMLElement): void => {
    const place = { top: element.scrollTop, fold, within: arrangement, over: above };
    leaveDayAt(at, { ...place, anchor: placeOfDay(at)?.anchor });
    window.clearTimeout(stands.current);
    stands.current = window.setTimeout(() => {
      if (box.current === element && element.clientHeight > 0)
        leaveDayAt(at, { ...place, anchor: anchorIn(element, fold) });
    }, STANDS_MS);
  };
  useEffect(() => () => window.clearTimeout(stands.current), []);

  const settle = (element: HTMLElement, to: Placing): void => {
    if (room.current !== null) room.current.style.height = "";
    const top = to.anchor === undefined ? (to.top ?? 0) : topAt(element, to.anchor);
    /* measured by where the day ends, not by what can be scrolled: the face that leaves is still laid over it, and goes */
    if (to.holds === true && room.current !== null) {
      const lacks = top + element.clientHeight - topIn(element, room.current);
      if (lacks > 0) room.current.style.height = `${Math.ceil(lacks)}px`;
    }
    element.scrollTop = top;
    for (const each of [over.current, currentBand.current])
      if (each !== null) heights.current.set(each, each.offsetHeight);
    look(element);
    setDatePassed(dateGone(element));
    leave(element);
  };
  /* a place that was left, in the box that scrolls now */
  const comeBack = (place: DayPlace): Placing => {
    if (place.within === arrangement) return { top: place.top, fold: place.fold };
    if (place.fold === undefined || arrangement === "asIs")
      return { anchor: place.anchor, top: 0, fold: undefined };
    /* the head is held over the hours in both: what had gone by of it goes by without (or with) the week's days */
    const gone = place.top - place.fold;
    const stripped = gone - place.over + aboveIn();
    return { top: place.fold + (gone > 0 ? Math.max(0, stripped) : 0), fold: place.fold };
  };
  /* the head left where it was pressed, `gone` px of it gone by: over the first sight of the hours, or over a day that opens at its head */
  const under = (gone: number, atHead: boolean): Placing => {
    const hours = atHead ? undefined : Math.max(0, lead);
    return { fold: hours, top: gone + (hours ?? 0), holds: true };
  };
  const aboveIn = (): number => (arrangement === "phone" ? (wide.current?.offsetTop ?? 0) : 0);

  /* how tall what is seen of the day is, for the room kept under its last hour */
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return undefined;
    const say = (): void =>
      element.style.setProperty("--day-view", `${String(element.clientHeight)}px`);
    say();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(say);
    watch.observe(element);
    return () => watch.disconnect();
  }, [box]);

  useLayoutEffect(() => {
    const element = box.current;
    if (element === null || (placing.top === undefined && placing.anchor === undefined)) return;
    settle(element, placing);
    const band = currentBand.current;
    if (pressed.current !== undefined) {
      /* the face that leaves fades out where it was, not where the scroll took it */
      const body = asIs.current;
      if (body !== null)
        body.style.setProperty(
          "--day-left",
          `${pressed.current.body - body.getBoundingClientRect().top}px`,
        );
      pressed.current = undefined;
    }
    if (band === null || placing.opens === undefined) return;
    if (placing.opens === "there")
      element.scrollTo({ top: topIn(element, band), behavior: reduce ? "auto" : "smooth" });
    else if (!reduce && typeof band.animate === "function")
      band.animate(
        [
          { height: `${PASSED_LINE_PX}px`, overflow: "clip" },
          { height: `${band.offsetHeight}px`, overflow: "clip" },
        ],
        { duration: DURATIONS.base * 1000, easing: "ease-out" },
      );
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once for each place it is put in
  }, [placing]);

  useLayoutEffect(() => {
    const element = box.current;
    if (element === null || placed.current === at) return;
    const saved = placeOfDay(at);
    if (pressedOn !== date) pressed.current = undefined;
    if (!ready) {
      /* a day opened anew as its list has its head on the screen while it is read */
      if (seen.current !== at && head && saved === undefined && pressed.current === undefined) {
        element.scrollTop = 0;
        setDatePassed(false);
        setScrolled(false);
      }
      seen.current = at;
      return;
    }
    placed.current = at;
    seen.current = at;
    opensAtBand.current = head;
    touched.current = false;
    setAbove(aboveIn());
    const axis = element.querySelector<HTMLElement>(`[data-fade-active] ${AXIS}`);
    if (pressed.current !== undefined) {
      setPlacing(under(pressed.current.gone, head));
      return;
    }
    if (saved !== undefined) setPlacing(comeBack(saved));
    else {
      const to = (axis === null ? 0 : topIn(element, axis)) + lead - PASSED_LINE_PX;
      setPlacing({ fold: undefined, top: head ? 0 : Math.max(0, to) });
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a day is put in its place once, when it is read: nothing read after moves it
  }, [at, ready]);

  /* another box scrolls (a fold, an unfold): what stood first stands first */
  const scrolls = useRef(arrangement);
  useLayoutEffect(() => {
    if (scrolls.current === arrangement) return;
    scrolls.current = arrangement;
    setAbove(aboveIn());
    const saved = placeOfDay(at);
    if (placed.current !== at || saved === undefined || (box.current?.clientHeight ?? 0) === 0)
      return;
    setPlacing(comeBack(saved));
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once for each change of the boxes
  }, [arrangement]);

  /* folded, what the head covers of the top is what the focus is brought clear of */
  useLayoutEffect(() => {
    setCovered(
      fold === undefined ? 0 : aboveIn() + (over.current?.offsetHeight ?? 0) + PASSED_LINE_PX,
    );
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- measured as it is folded
  }, [fold, arrangement]);

  /* the scroll is hidden while a row's page is the whole screen (under 600px) and its place goes with it: when it is drawn again it is put back where it was */
  const shownAgain = useEffectEvent((element: HTMLElement): void => {
    const saved = placeOfDay(at);
    if (saved === undefined || placed.current !== at) return;
    const to = comeBack(saved);
    if (to.fold === fold) settle(element, to);
    else setPlacing(to);
  });
  useEffect(() => {
    const element = box.current;
    if (element === null || typeof ResizeObserver === "undefined") return undefined;
    let shown = element.clientHeight > 0;
    const watch = new ResizeObserver(() => {
      const now = element.clientHeight > 0;
      if (now && !shown) shownAgain(element);
      shown = now;
    });
    watch.observe(element);
    return () => watch.disconnect();
  }, [at, box]);

  const grew = useEffectEvent((what: HTMLElement, by: number): void => {
    const element = box.current;
    if (element === null || !element.contains(what) || placed.current !== at) return;
    const top = element.getBoundingClientRect().top;
    const wasOver = what.getBoundingClientRect().bottom - by <= top + 0.5;
    const opening =
      what === currentBand.current &&
      !touched.current &&
      !opensAtBand.current &&
      fold === undefined;
    if (!wasOver && !opening) return;
    element.scrollTop += by;
    look(element);
  });
  const watchHeight = useCallback((node: HTMLElement): (() => void) | undefined => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => {
      const before = heights.current.get(node);
      const height = node.offsetHeight;
      heights.current.set(node, height);
      /* hidden and drawn again it is no taller: the scroll is put back by itself */
      if (before !== undefined && before > 0 && height > 0 && before !== height)
        grew(node, height - before);
    });
    watch.observe(node, { box: "border-box" });
    return () => watch.disconnect();
  }, []);
  useEffect(() => (over.current === null ? undefined : watchHeight(over.current)), [watchHeight]);
  /* Bind the observer to the node's lifetime without rendering again when the view changes. */
  const band = useCallback<RefCallback<HTMLDivElement>>(
    (node) => {
      if (node === null) return undefined;
      currentBand.current = node;
      const stop = watchHeight(node);
      return () => {
        stop?.();
        /* The previous face can detach after its replacement has attached. */
        if (currentBand.current === node) currentBand.current = null;
      };
    },
    [watchHeight],
  );

  /* the date line can go by with no scroll (what is over it folds away), so it is watched, not read from the scroll */
  useEffect(() => {
    const line = dateLine.current;
    if (line === null || box.current === null) return undefined;
    const watch = new IntersectionObserver(
      () => {
        if (box.current !== null && line.offsetHeight > 0) setDatePassed(dateGone(box.current));
      },
      { root: box.current },
    );
    watch.observe(line);
    return () => watch.disconnect();
  }, [box]);

  const toTop = (): void => {
    touched.current = true;
    const element = box.current;
    /* folded, the head is whole from `fold` up: nothing is gained by going past it to the first hours */
    element?.scrollTo({
      top: Math.min(element.scrollTop, fold ?? 0),
      behavior: reduce ? "auto" : "smooth",
    });
  };
  const askedToTop = useEffectEvent((day: LocalDate): void => {
    if (day === date) toTop();
  });
  useEffect(() => onDayToTop((day) => askedToTop(day)), []);

  const openBand = (goes = false): void => {
    touched.current = true;
    const element = box.current;
    if (element === null) return;
    if (fold === undefined) {
      if (goes && currentBand.current !== null)
        element.scrollTo({
          top: topIn(element, currentBand.current),
          behavior: reduce ? "auto" : "smooth",
        });
      return;
    }
    /* gone by, the hours that are seen stay while it opens over them; under the head it opens where its line is */
    if (passed)
      setPlacing({
        fold: undefined,
        anchor: anchorIn(element, fold),
        ...(goes ? { opens: "there" } : {}),
      });
    else setPlacing({ fold: undefined, top: Math.max(0, element.scrollTop - fold), opens: "here" });
  };

  return {
    boxes,
    dateLine,
    over,
    room,
    band,
    passed,
    datePassed,
    scrolled,
    fold,
    above,
    covered,
    headStands: pressedOn === date,
    onScroll: () => {
      const element = box.current;
      if (element === null || placed.current !== at) return;
      look(element);
      leave(element);
    },
    gesture: () => {
      touched.current = true;
    },
    pressView: (next) => {
      const element = box.current;
      if (element === null || arrangement === "asIs" || next === view) return;
      const gone = Math.max(0, element.scrollTop - (fold ?? 0));
      pressed.current = { gone, body: asIs.current?.getBoundingClientRect().top ?? 0 };
      setPressedOn(date);
      if (!ready) return;
      /* a day that is read is put in its place as the view is drawn: the band is not drawn open first, to be folded */
      const to = dayPlaceKey(next, date, beside);
      placed.current = to;
      seen.current = to;
      opensAtBand.current = next === "list" || atBand;
      touched.current = false;
      setAbove(aboveIn());
      setPlacing(under(gone, opensAtBand.current));
    },
    toBand: () => openBand(true),
    openBand: () => openBand(),
    toTop,
  };
}
