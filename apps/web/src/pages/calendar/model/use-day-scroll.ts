import { Duration } from "effect";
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
import { afterDelay } from "~/shared/runtime/index.ts";
import { AXIS_TOP_ROOM, LABEL_LEAD, PASSED_LINE_PX } from "~/entities/plan-item/index.ts";
import { DURATIONS, useReducedMotion } from "~/shared/ui/motion/index.ts";
import { AXIS, anchorIn, topAt, topIn } from "./day-anchor.ts";
import type { DayArrangement } from "./use-day-arrangement.ts";
import { useGoneBy } from "./use-gone-by.ts";
import { useKeptHeights } from "./use-kept-heights.ts";

type Box = RefObject<HTMLDivElement | null>;

/** The line of the day's photos, which the app bar's press brings under the head. */
const PHOTO_LINE = "[data-slot=day-photo-line]";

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
  /** The head was on the screen before this day was: it was opened from another day here, or its view was pressed before it was read. It stays, and says this day while the day is read. */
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
  /** The line of the day's photos under the head: now, or as the day is put in its place. */
  readonly toPhotos: () => void;
}

/** Where the scroll is put, with the fold it is put in: the fold is drawn first, then the scroll goes there, before a paint. */
interface Placing extends Partial<Pick<DayPlace, "top" | "anchor">> {
  readonly fold: number | undefined;
  /** The head is held where it was even over a day that ends sooner. */
  readonly holds?: boolean;
  /** Then the band is opened: under the head in 200ms, or (it had gone by) scrolled to. */
  readonly opens?: "here" | "there";
  /** The line that was pressed goes as the band opens: the focus goes on in the band. */
  readonly focuses?: boolean;
}

/** The first thing in the band to be pressed takes the focus (not its field: that would bring the keyboard up). */
const focusIn = (band: HTMLElement): void =>
  band.querySelector<HTMLElement>("a[href], button:not(:disabled)")?.focus({ preventScroll: true });

/** How long the scroll has stood before what is first in it is looked for. */
const STANDS = Duration.millis(120);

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
 * (`fold`), and only what is under the head changes. Another day opened from the timetable does the same with what is seen
 * of the head (the day that was pressed is in it); gone by, it stays gone, and the day opens past its own. What is wholly
 * over the top and grows or shrinks there (the routines come after the plans) is taken off the scroll, so nothing that is
 * seen moves. A window that is folded or unfolded has another box scroll: what stood first stands first in it.
 */
export function useDayScroll({
  date,
  view,
  ready,
  first,
  atBand,
  arrangement,
  beside,
  filling,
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
  /** Something is on its way to the day, in hand or carried: the band is open for it, whichever view is pressed. */
  readonly filling: boolean;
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
  /* named one by one, not looked up in `boxes`: what scrolls is seen to be a ref, and is written to */
  const box = arrangement === "phone" ? phone : arrangement === "wide" ? wide : asIs;
  const dateLine = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const currentBand = useRef<HTMLDivElement | null>(null);
  const placed = useRef<string | undefined>(undefined);
  const seen = useRef<string | undefined>(undefined);
  const touched = useRef(false);
  const opensAtBand = useRef(head);
  const stands = useRef<(() => void) | undefined>(undefined);
  /* the day whose line of photos was asked for before it was put in its place */
  const askedPhotos = useRef<LocalDate | undefined>(undefined);
  /* the view pressed in the head: how much of the head had gone by then */
  const pressed = useRef<number | undefined>(undefined);
  const [pressedOn, setPressedOn] = useState<LocalDate>();
  if (pressedOn !== undefined && pressedOn !== date) setPressedOn(undefined);
  /* another day is opened in the same page: what stood of the head stands on */
  const [shown, setShown] = useState({ date, turned: false });
  if (shown.date !== date) setShown({ date, turned: true });
  const turned = shown.turned && view === "timetable" && arrangement !== "asIs";
  const [above, setAbove] = useState(0);
  const [covered, setCovered] = useState(0);
  const [placing, setPlacing] = useState<Placing>({ fold: undefined });
  const { fold } = placing;
  const reduce = useReducedMotion();

  const gone = useGoneBy({
    box,
    dateLine,
    over,
    band: currentBand,
    hours: view === "timetable",
    fold,
  });
  const leave = (element: HTMLElement): void => {
    const holds = (room.current?.offsetHeight ?? 0) > 0;
    const place = { top: element.scrollTop, fold, holds, within: arrangement, over: above };
    leaveDayAt(at, { ...place, anchor: placeOfDay(at)?.anchor });
    stands.current?.();
    stands.current = afterDelay(STANDS, () => {
      if (box.current === element && element.clientHeight > 0)
        leaveDayAt(at, { ...place, anchor: anchorIn(element, fold) });
    });
  };
  useEffect(() => () => stands.current?.(), []);

  /* what stands over the rows grew: what is wholly over the top (and the band as the day opens) is taken off the scroll */
  const kept = useKeptHeights((what, by) => {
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
    gone.look(element);
  });

  const settle = (element: HTMLElement, to: Placing): void => {
    if (room.current !== null) room.current.style.height = "";
    const top = to.anchor === undefined ? (to.top ?? 0) : topAt(element, to.anchor);
    /* measured by where the day ends, not by what can be scrolled: the face that leaves is still laid over it, and goes */
    if (to.holds === true && room.current !== null) {
      const lacks = top + element.clientHeight - topIn(element, room.current);
      if (lacks > 0) room.current.style.height = `${Math.ceil(lacks)}px`;
    }
    element.scrollTop = top;
    kept.measure([over.current, currentBand.current]);
    gone.look(element);
    gone.lookAtDate(element);
    leave(element);
  };
  /* a place that was left, in the box that scrolls now */
  const comeBack = (place: DayPlace): Placing => {
    const { fold: folded, holds } = place;
    if (place.within === arrangement) return { top: place.top, fold: folded, holds };
    if (folded === undefined || arrangement === "asIs")
      return { anchor: place.anchor, top: 0, fold: undefined };
    /* the head is held over the hours in both: what had gone by of it goes by without (or with) the week's days */
    const by = place.top - folded;
    const stripped = by - place.over + aboveIn(wide.current);
    return { top: folded + (by > 0 ? Math.max(0, stripped) : 0), fold: folded, holds };
  };
  /* the head left where it was pressed, `by` px of it gone by: over the first sight of the hours, or over a day whose band is open under it */
  const under = (by: number, open: boolean): Placing => {
    const hours = open ? undefined : Math.max(0, lead);
    return { fold: hours, top: by + (hours ?? 0), holds: true };
  };
  /* the box is handed in, so that what is set from the measure is seen to come from the DOM */
  const aboveIn = (scroll: HTMLElement | null): number =>
    arrangement === "phone" ? (scroll?.offsetTop ?? 0) : 0;
  const headEnd = (): number => aboveIn(wide.current) + (over.current?.offsetHeight ?? 0);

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

  /* once for each place the scroll is put in */
  const putIn = useEffectEvent((to: Placing): void => {
    const element = box.current;
    if (element === null || (to.top === undefined && to.anchor === undefined)) return;
    settle(element, to);
    const band = currentBand.current;
    pressed.current = undefined;
    if (band === null || to.opens === undefined) return;
    if (to.focuses === true) focusIn(band);
    if (to.opens === "there")
      element.scrollTo({ top: topIn(element, band), behavior: reduce ? "auto" : "smooth" });
    else if (!reduce && typeof band.animate === "function")
      band.animate(
        [
          { height: `${PASSED_LINE_PX}px`, overflow: "clip" },
          { height: `${band.offsetHeight}px`, overflow: "clip" },
        ],
        { duration: DURATIONS.base * 1000, easing: "ease-out" },
      );
  });
  useLayoutEffect(() => putIn(placing), [placing]);

  /* a day is put in its place once, when it is read: nothing read after moves it */
  const placeDay = useEffectEvent((): void => {
    const element = box.current;
    if (element === null || placed.current === at) return;
    /* the day before is not in its place any more: come back to before this one is read, it is put there again */
    placed.current = undefined;
    const saved = placeOfDay(at);
    if (pressedOn !== date) pressed.current = undefined;
    if (!ready) {
      if (seen.current !== at && saved === undefined && pressed.current === undefined) {
        if (turned) {
          /* the head had gone by: one that is taller on this day does not come in under the bar */
          if (gone.headPassed.current)
            element.scrollTop = Math.max(element.scrollTop, headEnd() + (fold ?? 0));
        } else if (head) {
          /* a day opened anew as its list has its head on the screen while it is read */
          element.scrollTop = 0;
          gone.none();
        }
      }
      seen.current = at;
      return;
    }
    placed.current = at;
    seen.current = at;
    const toPhotoLine = askedPhotos.current === date && element.querySelector(PHOTO_LINE) !== null;
    askedPhotos.current = undefined;
    const stays = turned && saved === undefined && !gone.headPassed.current;
    const by =
      pressed.current ??
      (stays ? Math.min(Math.max(0, element.scrollTop - (fold ?? 0)), headEnd()) : undefined);
    opensAtBand.current = head || (by !== undefined && filling);
    touched.current = false;
    setAbove(aboveIn(wide.current));
    if (toPhotoLine) {
      setPlacing({ anchor: { find: PHOTO_LINE, offset: 0 }, fold: undefined, holds: true });
      return;
    }
    if (by !== undefined) {
      setPlacing(under(by, opensAtBand.current));
      return;
    }
    /* the hours are looked for once the band is drawn open over them: the day before may have left it folded */
    const own = head ? { top: 0 } : { anchor: { find: AXIS, offset: -lead } };
    setPlacing(saved === undefined ? { ...own, fold: undefined } : comeBack(saved));
  });
  useLayoutEffect(() => placeDay(), [at, ready]);

  /* another box scrolls (a fold, an unfold): what stood first stands first */
  const scrolls = useRef(arrangement);
  const boxChanged = useEffectEvent((): void => {
    if (scrolls.current === arrangement) return;
    scrolls.current = arrangement;
    setAbove(aboveIn(wide.current));
    const saved = placeOfDay(at);
    if (placed.current !== at || saved === undefined || (box.current?.clientHeight ?? 0) === 0)
      return;
    setPlacing(comeBack(saved));
  });
  useLayoutEffect(() => boxChanged(), [arrangement]);

  /* folded, what the head covers of the top is what the focus is brought clear of */
  const measureCovered = useEffectEvent((): void => {
    const head = over.current?.offsetHeight ?? 0;
    setCovered(fold === undefined ? 0 : aboveIn(wide.current) + head + PASSED_LINE_PX);
  });
  useLayoutEffect(() => measureCovered(), [fold, arrangement]);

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

  const { watch: watchHeight } = kept;
  useEffect(() => (over.current === null ? undefined : watchHeight(over.current)), [watchHeight]);
  /* Bind the observer to the node's lifetime without rendering again when the view changes. */
  const band = useCallback<RefCallback<HTMLDivElement>>(
    (node) => {
      if (node === null) return undefined;
      currentBand.current = node;
      const stop = watchHeight(node);
      return () => {
        stop?.();
        currentBand.current = null;
      };
    },
    [watchHeight],
  );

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
      if (!goes || currentBand.current === null) return;
      element.scrollTo({
        top: topIn(element, currentBand.current),
        behavior: reduce ? "auto" : "smooth",
      });
      focusIn(currentBand.current);
      return;
    }
    /* gone by, the hours that are seen stay while it opens over them; under the head it opens where its line is */
    if (gone.passed)
      setPlacing({
        fold: undefined,
        anchor: anchorIn(element, fold),
        ...(goes ? { opens: "there", focuses: true } : {}),
      });
    else
      setPlacing({
        fold: undefined,
        top: Math.max(0, element.scrollTop - fold),
        opens: "here",
        focuses: goes,
      });
  };

  const toPhotos = (): void => {
    const element = box.current;
    if (element === null || placed.current !== at) {
      askedPhotos.current = date;
      return;
    }
    /* where the list scrolls alone the line stands over it, and is seen */
    if (element.querySelector(PHOTO_LINE) === null) return;
    touched.current = true;
    setPlacing({ anchor: { find: PHOTO_LINE, offset: 0 }, fold: undefined, holds: true });
  };

  return {
    boxes,
    dateLine,
    over,
    room,
    band,
    passed: gone.passed,
    datePassed: gone.datePassed,
    scrolled: gone.scrolled,
    fold,
    above,
    covered,
    headStands: shown.turned || pressedOn === date,
    onScroll: () => {
      const element = box.current;
      if (element === null || (placed.current !== at && !turned)) return;
      gone.look(element);
      gone.lookAtDate(element);
      if (placed.current === at) leave(element);
    },
    gesture: () => {
      touched.current = true;
    },
    pressView: (next) => {
      const element = box.current;
      if (element === null || arrangement === "asIs" || next === view) return;
      const by = Math.max(0, element.scrollTop - (fold ?? 0));
      pressed.current = by;
      setPressedOn(date);
      if (!ready) return;
      /* a day that is read is put in its place as the view is drawn: the band is not drawn open first, to be folded */
      const to = dayPlaceKey(next, date, beside);
      placed.current = to;
      seen.current = to;
      opensAtBand.current = next === "list" || atBand || filling;
      touched.current = false;
      setAbove(aboveIn(wide.current));
      setPlacing(under(by, opensAtBand.current));
    },
    toBand: () => openBand(true),
    openBand: () => openBand(),
    toTop,
    toPhotos,
  };
}
