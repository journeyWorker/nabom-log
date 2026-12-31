import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react";
import { cx } from "~/shared/lib/classes/index.ts";
import {
  addDays,
  daysInMonth,
  firstDayOf,
  formatMonthHead,
  makeDate,
  monthOf,
  partsOf,
  shiftMonth,
  todayOf,
  weekdayOf,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { MonthSteps, WeekdayRow } from "~/shared/ui/index.ts";
import { monthAt, LABEL_PX } from "../model/months.ts";
import { nextPicked, standingIn, type Picked, type PickView } from "../model/selection.ts";
import { PICK_WINDOW, useMonthScroll, type MonthScroll } from "../model/use-month-scroll.ts";
import { MonthView } from "./month-view.tsx";

/** What a head that stands outside the calendar moves it by (the calendar tab's): the calendar knows the month it is on its way to. */
export type CalendarMoves = Pick<MonthScroll, "step" | "show">;

interface Shared {
  readonly ref?: Ref<CalendarMoves> | undefined;
  /** The earliest day that can be chosen; none when there is no such day (the past is chosen too). */
  readonly min?: LocalDate | undefined;
  /** The latest day that can be chosen. */
  readonly max?: LocalDate | undefined;
  /** The month the calendar is asked to show; the calendar scrolls to it when it changes and is not at it. */
  readonly month?: YearMonth | undefined;
  /** The month that has most of the window changed (the head names it). */
  readonly onVisibleMonth?: ((month: YearMonth) => void) | undefined;
  /** The calendar takes the height it is given and the tile is what puts five weeks in it (the calendar tab). Without it the window is `height` px. */
  readonly fill?: boolean | undefined;
  readonly height?: number | undefined;
  /** One line under the calendar, for a rule the calendar enforces. */
  readonly hint?: string | undefined;
  /** Drawn over a day's tile, not pressed (the days a routine falls on). */
  readonly overlay?: PickView["overlay"];
  /** The days are places a row is dropped on (`data-place-day`). */
  readonly drop?: boolean | undefined;
  /** The day a carried row is over, outlined as the place it would be put on. */
  readonly dropOver?: LocalDate | undefined;
  /** The name of a calendar that is only looked at. */
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

export type DayCalendarProps = Shared &
  (
    | {
        /** One day: a press on a day is the choice, with no second step. */
        readonly mode: "day";
        readonly selected?: LocalDate | undefined;
        readonly onSelect: (date: LocalDate) => void;
      }
    | {
        /** The days from a start to an end: see `nextPicked`. The value is controlled and `onChange` runs at each press. */
        readonly mode: "range";
        readonly selected?: Picked | undefined;
        readonly onChange: (picked: Picked) => void;
      }
    | {
        /** Only looked at: nothing in it is pressed. */
        readonly mode: "look";
      }
  );

/** The keys the browser itself scrolls a focused scroller by. */
const SCROLL_KEYS: ReadonlySet<string> = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

const KEY_STEP: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

/** The day a key moves to from `date`, or none for a key that moves nothing. */
const movedTo = (date: LocalDate, key: string): LocalDate | undefined => {
  const step = KEY_STEP[key];
  if (step !== undefined) return addDays(date, step);
  if (key === "Home") return addDays(date, -weekdayOf(date));
  if (key === "End") return addDays(date, 6 - weekdayOf(date));
  if (key !== "PageUp" && key !== "PageDown") return undefined;
  const month = shiftMonth(monthOf(date), key === "PageUp" ? -1 : 1);
  return makeDate(
    partsOf(firstDayOf(month)).year,
    partsOf(firstDayOf(month)).month,
    Math.min(partsOf(date).day, daysInMonth(month)),
  );
};

/**
 * The calendar: the one that the calendar tab shows and every place that chooses a day is made of (D63). The months
 * are one scroll, one under the other with no end that matters (a hundred years each way), and a swipe across turns one
 * month; the days are the calendar's tiles (D60) with what is on them, so a day is chosen while looking at what is
 * written there. `mode` says what a press does: choose a day, choose a start and an end, or nothing.
 */
export function DayCalendar(props: DayCalendarProps) {
  const { min, max, mode, fill = false } = props;
  const selected =
    props.mode === "day"
      ? props.selected
      : props.mode === "range"
        ? props.selected?.from
        : undefined;
  const today = todayOf();
  const scroll = useMonthScroll({
    fill,
    height: props.height,
    month: props.month,
    /* a calendar that is chosen from opens at the week of the chosen day, or of the first day that can be chosen from today */
    openDay:
      fill || mode === "look"
        ? undefined
        : (selected ?? (min !== undefined && min > today ? min : today)),
    onVisibleMonth: props.onVisibleMonth,
  });
  const { step, show } = scroll;
  useImperativeHandle(props.ref, () => ({ step, show }), [step, show]);
  const [focus, setFocus] = useState<
    { readonly date: LocalDate; readonly turn: number } | undefined
  >(undefined);

  const disabled = useCallback(
    (date: LocalDate): boolean =>
      (min !== undefined && date < min) || (max !== undefined && date > max),
    [min, max],
  );
  /* the press is the same function at every render (the cells are drawn again only when what they show changed): it reads what the calendar was given last */
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const press = useCallback((date: LocalDate): void => {
    const now = latest.current;
    if ((now.min !== undefined && date < now.min) || (now.max !== undefined && date > now.max))
      return;
    if (now.mode === "day") now.onSelect(date);
    else if (now.mode === "range") now.onChange(nextPicked(now.selected, date));
  }, []);

  /* Tab stops on one day: the focused one, the chosen one or today, or the first that can be chosen of the month in the window */
  const firstChoosable = (): LocalDate | undefined => {
    const { year, month } = partsOf(firstDayOf(scroll.visible));
    for (let day = 1; day <= daysInMonth(scroll.visible); day += 1)
      if (!disabled(makeDate(year, month, day))) return makeDate(year, month, day);
    return undefined;
  };
  const wanted = focus?.date ?? selected ?? todayOf();
  const tabStop =
    mode === "look"
      ? undefined
      : scroll.isDrawn(wanted) && !disabled(wanted)
        ? wanted
        : firstChoosable();

  const { overlay, drop, dropOver } = props;
  const rangeSelected = props.mode === "range" ? props.selected : undefined;
  const daySelected = props.mode === "day" ? props.selected : undefined;
  /* one object while nothing it says changed: a month is drawn again only when it does */
  const view = useMemo(
    (): PickView => ({
      interactive: mode !== "look",
      standing: (date) =>
        mode === "day"
          ? date === daySelected
            ? "edge"
            : undefined
          : mode === "range"
            ? standingIn(rangeSelected, date)
            : undefined,
      disabled,
      tabStop,
      drop: drop === true,
      dropOver,
      overlay,
    }),
    [mode, daySelected, rangeSelected, disabled, tabStop, drop, dropOver, overlay],
  );

  /* the arrow keys move between days, PageUp and PageDown between months; the day is scrolled to and then focused */
  const onKeyDown = (event: KeyboardEvent): void => {
    const here =
      event.target instanceof Element
        ? event.target.closest("[data-date]")?.getAttribute("data-date")
        : undefined;
    if (here === null || here === undefined) {
      if (SCROLL_KEYS.has(event.key)) scroll.takeOver();
      return;
    }
    const next = movedTo(here, event.key);
    if (next === undefined) return;
    event.preventDefault();
    scroll.reveal(next);
    setFocus((now) => ({ date: next, turn: (now?.turn ?? 0) + 1 }));
  };
  useEffect(() => {
    if (focus === undefined) return;
    const element = scroll.scroller.current?.querySelector<HTMLElement>(
      `[data-date="${focus.date}"]`,
    );
    element?.focus({ preventScroll: true });
  }, [focus, scroll.scroller]);

  const blocks = [];
  for (let index = scroll.span.first; index <= scroll.span.last; index += 1) {
    const month = monthAt(scroll.strip, index);
    const begin = scroll.strip.offsets[index] ?? 0;
    blocks.push(
      <div
        key={month}
        style={{
          position: "absolute",
          top: begin,
          left: 0,
          right: 0,
          height: (scroll.strip.offsets[index + 1] ?? begin) - begin,
        }}
        className="overflow-hidden"
      >
        {/* the head names the month in the window (the calendar's own head, or the tab's head that follows it): that month's own line keeps its room and says nothing, so the name is not said twice; the month a scroll brings in under it is named on its line */}
        <p
          aria-hidden
          style={{ height: LABEL_PX }}
          className={cx(
            "flex items-center px-1 text-label font-bold",
            month === scroll.visible && "invisible",
          )}
        >
          {formatMonthHead(month)}
        </p>
        <MonthView
          month={month}
          openDay={undefined}
          tile={scroll.tile}
          tileWidth={scroll.tileWidth}
          pick={view}
          reading={index >= scroll.reading.first && index <= scroll.reading.last}
          edgeToEdge={fill}
          onSelectDay={press}
        />
      </div>,
    );
  }

  return (
    <div className={cx("flex min-h-0 flex-col", fill && "flex-1", props.className)}>
      {/* a calendar that is chosen from has the head the calendar tab has: the month in the window, `‹ ›` and `오늘`; the tab's own is its screen's head */}
      {!fill && (
        <div className="flex min-h-target items-center justify-between pl-1">
          <p aria-live="polite" className="text-body font-bold">
            {formatMonthHead(scroll.visible)}
          </p>
          <MonthSteps
            away={scroll.visible !== monthOf(todayOf())}
            onStep={scroll.step}
            onToday={scroll.today}
          />
        </div>
      )}
      <WeekdayRow />
      <div
        ref={scroll.scroller}
        tabIndex={mode === "look" ? 0 : undefined}
        role={mode === "look" ? "group" : undefined}
        aria-label={mode === "look" ? props.label : undefined}
        style={fill ? undefined : { height: props.height ?? PICK_WINDOW }}
        onScroll={scroll.onScroll}
        onKeyDown={onKeyDown}
        {...scroll.hand}
        className={cx(
          "relative min-h-0 touch-pan-y overflow-y-auto overscroll-contain [overflow-anchor:none]",
          fill && "flex-1",
        )}
      >
        <div
          style={{ height: scroll.strip.offsets[scroll.strip.offsets.length - 1] ?? 0 }}
          className="relative"
        >
          {blocks}
        </div>
      </div>
      {props.hint !== undefined && (
        <p className="pt-1 text-center text-caption text-muted-foreground">{props.hint}</p>
      )}
    </div>
  );
}
