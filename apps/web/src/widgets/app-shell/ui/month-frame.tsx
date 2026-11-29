import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  monthGrid,
  weekdayShortLabel,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/** Sunday's name is the red of a holiday and Saturday's the blue; the others are the quiet text. */
const WEEKDAY_COLOUR: Readonly<Record<number, string>> = { 0: "text-holiday", 6: "text-saturday" };

/** A day tile is never lower than this: when the window is too short for it the calendar is scrolled (tokens-delta 3.2). */
const TILE_FLOOR = 96;

/** The tile of one day: the `tile` face with 12px corners (`control`), 3px from the next (no line between days).  The month is six rows that share the height they are given, so a cell holds what fits and cuts the rest (`min-h-0`). */
export const CELL_FRAME = "min-h-0 overflow-hidden rounded-control bg-tile";

/**
 * A month as the paper draws it: the weekday names over a Sunday-first frame of days, the weeks the month has (five or
 * six: no empty row is drawn for a month that has five). It takes the height it is given, split between the weeks, so
 * the calendar is as high in a month of five weeks as in one of six and a cell is taller in the first (D58). The calendar fills the days; the frame shown while the app opens leaves them
 * empty.
 */
export function MonthFrame({
  month,
  label,
  busy,
  renderDay,
}: {
  readonly month: YearMonth;
  readonly label: string;
  readonly busy: boolean;
  /** `height` is the height of a day tile in px (0 until the frame is measured): what a tile can hold depends on it. */
  readonly renderDay: (date: LocalDate, height: number) => ReactNode;
}) {
  const weeks = monthGrid(month);
  const grid = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const element = grid.current;
    if (element === null || typeof ResizeObserver === "undefined") return undefined;
    const read = (): void =>
      setHeight((element.clientHeight - 3 * (weeks.length - 1)) / weeks.length);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, [weeks.length]);
  return (
    <div
      role="group"
      aria-label={label}
      aria-busy={busy}
      className="flex min-h-0 flex-1 flex-col px-0.5"
    >
      <div aria-hidden className="grid grid-cols-7 pb-1">
        {WEEKDAYS.map((weekday) => (
          <span
            key={weekday}
            className={`flex h-7 items-center justify-center text-label ${WEEKDAY_COLOUR[weekday] ?? "text-muted-foreground"}`}
          >
            {weekdayShortLabel(weekday)}
          </span>
        ))}
      </div>
      <div
        ref={grid}
        style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(${TILE_FLOOR}px, 1fr))` }}
        className="grid flex-1 grid-cols-7 gap-[3px]"
      >
        {weeks
          .flat()
          .map((date, index) =>
            date === undefined ? (
              <div key={`blank-${index}`} aria-hidden />
            ) : (
              <Fragment key={date}>{renderDay(date, height)}</Fragment>
            ),
          )}
      </div>
    </div>
  );
}
