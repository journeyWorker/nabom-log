import { memo, type ReactNode } from "react";
import { Fade } from "~/shared/ui/motion/index.ts";
import { CELL_FACE, CELL_FRAME, Pressable, Skeleton } from "~/shared/ui/index.ts";
import type { EmotionState, RainKind } from "@nabom/domain";
import { EmotionFace } from "~/entities/day-record/index.ts";
import { summarize, type Entry } from "~/entities/plan-item/index.ts";
import type { DaySticker } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { partsOf, todayOf, weekdayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { IconPhoto, PenArrow } from "~/shared/ui/art/index.ts";
import { CellWeather, newsWords } from "~/features/weather/index.ts";
import { bandsOn, lanesOn, type Band } from "../model/bands.ts";
import {
  dotsOf,
  FACE_UNDER,
  layoutOf,
  slotsOf,
  tileFit,
  titlesOf,
  traceOf,
  type Dot,
  type Trace,
} from "../model/slots.ts";
import { CellBands } from "./cell-bands.tsx";
import { CellPlaces } from "./cell-places.tsx";

/** A tile with no room for its routine dots draws none (its name says them). */
const NO_DOTS: ReadonlyArray<Dot> = [];

const labelOf = (
  date: LocalDate,
  isToday: boolean,
  dayEntries: ReadonlyArray<Entry>,
  bonus: ReadonlyArray<Entry>,
  extras: {
    mood: EmotionState | undefined;
    stickers: number;
    photo: boolean;
    holiday: string | undefined;
    spans: number;
    selected: boolean;
    weather: RainKind | undefined;
  },
): string => {
  const { month, day } = partsOf(date);
  const summary = summarize(dayEntries, bonus);
  const parts = [
    summary.total === 0
      ? m.calendar_cell_label_empty({ month, day })
      : m.calendar_cell_label({ month, day, count: summary.total }),
    /* what was done is said when something was, and not of a day ahead: a 0 there reads as a judgement and as untrue (C-5 of the design review of 2026.12.02-7) */
    ...(summary.done > 0 && date <= todayOf()
      ? [m.calendar_cell_done({ count: summary.done })]
      : []),
    ...(extras.holiday === undefined ? [] : [m.calendar_cell_holiday({ name: extras.holiday })]),
    ...(summary.postponed > 0 ? [m.calendar_cell_postponed({ count: summary.postponed })] : []),
    ...(extras.spans > 0 ? [m.calendar_cell_span({ count: extras.spans })] : []),
    ...(summary.bonus > 0 ? [m.calendar_cell_bonus({ count: summary.bonus })] : []),
    ...(extras.stickers > 0 ? [m.calendar_cell_routine({ count: extras.stickers })] : []),
    ...(extras.mood === undefined ? [] : [m.calendar_cell_mood({ name: extras.mood.name })]),
    ...(extras.photo ? [m.calendar_cell_photo()] : []),
    ...(extras.weather === undefined ? [] : [newsWords(extras.weather)]),
  ];
  const named = extras.selected ? [...parts, m.calendar_cell_selected()] : parts;
  return isToday ? `${m.calendar_cell_today()}, ${named.join(", ")}` : named.join(", ");
};

/** The pen arrow of a postponed plan and where it went (the day, or 언젠가 in the handwriting of the day page's tag), on the line after the last place (4px under it). */
function PostponedMark({ trace }: { readonly trace: Trace }) {
  return (
    <span aria-hidden className="tabular mt-0.5 flex h-5 items-center text-label text-foreground">
      {trace.toDay === undefined ? (
        <>
          <PenArrow variant={trace.variant} size={12} className="mr-0.5" />
          <span className="hand text-caption whitespace-nowrap text-pen">{m.common_someday()}</span>
        </>
      ) : (
        <>
          <PenArrow variant={trace.variant} size={12} className="mx-1" />
          {trace.toDay}
        </>
      )}
    </span>
  );
}

/**
 * One day: its number, the places of its plans, the arrow of a postponed plan. The whole cell is one button; nothing
 * inside it is pressed on its own. While the month is read the cell holds only its number.
 */
export const DayCell = memo(function DayCell({
  date,
  isToday,
  selected = false,
  between = false,
  disabled = false,
  interactive = true,
  tabStop = false,
  drop = false,
  dropOver = false,
  overlay,
  weather,
  height = 0,
  width = 0,
  loading = false,
  dayEntries,
  bonus,
  held,
  delays,
  stickers,
  mood,
  hasPhoto,
  holiday,
  bands,
  lanes,
  onSelect,
}: {
  readonly date: LocalDate;
  readonly isToday: boolean;
  /** The day that is chosen (the one the column beside the calendar shows, the day a picker holds): the card face and a 2px ink line (D60). */
  readonly selected?: boolean;
  /** A day between the start and the end of a range that is being chosen: the card face, no line. */
  readonly between?: boolean;
  /** A day that cannot be chosen: dimmed and not pressed. */
  readonly disabled?: boolean;
  /** `false` is a calendar that is only looked at: the tile is not a button and a reader is not told of it. */
  readonly interactive?: boolean;
  /** The one day of the calendar that the Tab key stops on (the others are reached with the arrow keys). */
  readonly tabStop?: boolean;
  /** The day is a place a row is dropped on (`data-place-day`). */
  readonly drop?: boolean;
  /** A carried row is over this day: the dashed outline of the hours' places says it would be put here. */
  readonly dropOver?: boolean;
  /** Drawn over the tile, not pressed (the day a routine falls on). */
  readonly overlay?: ReactNode;
  /** What the forecast says for the day: the mark of rain or snow; none when it says neither or the forecast is not read. */
  readonly weather?: RainKind | undefined;
  /** The height of the tile in px (0 while it is not measured): the places and the marks that fit under the number. */
  readonly height?: number;
  /** The width of the tile in px (0 while it is not measured): a narrow one has its emotion's face on a line under the number. */
  readonly width?: number;
  /** The month is being read: a pulsing mark stands where its places will, so an empty tile is not mistaken for a day with nothing. */
  readonly loading?: boolean;
  readonly dayEntries: ReadonlyArray<Entry>;
  /** The plans done on this day that were planned for a later one: acorns of the day. */
  readonly bonus: ReadonlyArray<Entry>;
  readonly held: ReadonlySet<string>;
  readonly delays: ReadonlyMap<string, number>;
  /** The routine stickers stuck on the day; the month's read is made once, by the grid. */
  readonly stickers: ReadonlyArray<DaySticker>;
  /** The emotion the day was given; none when it was given none. */
  readonly mood: EmotionState | undefined;
  readonly hasPhoto: boolean;
  /** The name of the public holiday the day is, when it is one: its number is red and a reader is told. */
  readonly holiday: string | undefined;
  /** The bands of the month and how many lanes its cells hold: this cell draws the ones that cross its day. */
  readonly bands: ReadonlyArray<Band>;
  readonly lanes: number;
  readonly onSelect: (date: LocalDate) => void;
}) {
  const dots = dotsOf(stickers);
  const trace = traceOf(dayEntries);
  const slots = slotsOf(dayEntries, bonus, held);
  const weekLanes = lanesOn(bands, date, lanes);
  const faceLine = mood !== undefined && width > 0 && width <= FACE_UNDER;
  const fit = tileFit(height, {
    places: slots.length > 0,
    dots: dots.length > 0,
    trace: trace !== undefined,
    photo: hasPhoto,
    faceLine,
    lanes: weekLanes,
  });
  const { shown, more } = layoutOf(slots, fit.places);
  const { shown: titles, more: titlesMore } = titlesOf(dayEntries, fit.lines);
  const weekday = weekdayOf(date);
  /* Sundays and the public holidays are the one red; the colour never says it alone: the cell's name says `공휴일` */
  const red = holiday !== undefined || weekday === 0;
  const crossing = bandsOn(bands, date);
  const name = labelOf(date, isToday, dayEntries, bonus, {
    mood,
    stickers: stickers.length,
    photo: hasPhoto,
    holiday,
    spans: crossing.length,
    selected,
    weather,
  });
  /* a day that cannot be chosen is not a tile: no face of its own (it lies on the paper), no hover, and its number in the
     quiet ink, which reads on the paper in both themes; what is written on it is still shown, at full strength */
  const className = cx(
    "group/cell @container/cell relative flex flex-col items-start gap-0.5 px-0.5 text-left transition-colors duration-100 ease-out motion-reduce:transition-none",
    interactive && !disabled && "hover:bg-accent active:bg-tile-pressed focus-visible:ring-inset",
    selected ? "selected-mark" : between ? "bg-card" : disabled ? undefined : CELL_FACE,
    CELL_FRAME,
    /* the place a row would be put is the dashed line of `drop-over` (D104), the same as the week strip's and the hours' */
    dropOver && "drop-over",
  );
  const inside = (
    <>
      {/* a cell with less than 44px inside (the number of 24px and the face of 20px side by side; the calendar column at 840px is 44px wide, 40px inside: container queries measure the inside) has no room for the number and the face side by side: the face goes on a line under the number */}
      <span
        aria-hidden
        className="flex w-full items-center justify-between @max-[44px]/cell:flex-col @max-[44px]/cell:items-start @max-[44px]/cell:justify-start"
      >
        <span
          aria-hidden
          className={cx(
            "tabular flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-medium",
            isToday && "bg-primary text-primary-foreground",
            !isToday && disabled && "text-muted-foreground",
            !isToday && !disabled && red && "text-holiday group-active/cell:text-foreground",
            !isToday &&
              !disabled &&
              !red &&
              weekday === 6 &&
              "text-saturday group-active/cell:text-foreground",
          )}
        >
          {partsOf(date).day}
        </span>
        {/* under the number of a narrow tile the face has a line of its own, after the plans' (`tileFit`) */}
        {mood !== undefined && (!faceLine || fit.face) && (
          <EmotionFace emotion={mood} size={20} decorative />
        )}
      </span>
      <Fade inline face={loading && "loading"} className="absolute! top-7 left-0.5 w-4/5">
        <Skeleton aria-hidden className="h-2.5 rounded-chip" />
      </Fade>
      {weekLanes > 0 && <CellBands day={date} bands={crossing} lanes={weekLanes} />}
      <CellPlaces
        shown={shown}
        more={more}
        titles={titles}
        titlesMore={titlesMore}
        dots={fit.dots ? dots : NO_DOTS}
        delays={delays}
      />
      <CellWeather kind={weather} />
      {trace !== undefined && fit.trace && <PostponedMark trace={trace} />}
      {/* the photo's mark is the last line of the tile, at its foot on the right, in the flow of the others: it never lies over them */}
      {fit.photo && (
        <span
          aria-hidden
          data-slot="cell-photo"
          className="mt-auto flex h-5 w-full shrink-0 items-end justify-end pr-1 pb-1 text-muted-foreground"
        >
          <IconPhoto size={16} />
        </span>
      )}
      {overlay}
    </>
  );
  /* a calendar that is only looked at: its tiles are not pressed and the calendar names itself once */
  if (!interactive)
    return (
      <div aria-hidden data-date={date} className={className}>
        {inside}
      </div>
    );
  return (
    <Pressable
      aria-label={name}
      aria-current={selected ? "date" : undefined}
      data-date={date}
      data-place-day={drop && !disabled ? date : undefined}
      data-drop-over={dropOver ? "" : undefined}
      disabled={disabled}
      tabIndex={tabStop ? 0 : -1}
      onClick={() => onSelect(date)}
      className={className}
    >
      {inside}
    </Pressable>
  );
});
