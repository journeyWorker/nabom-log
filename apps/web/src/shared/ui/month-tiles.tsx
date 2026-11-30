import { Fragment, type ReactNode } from "react";
import { monthGrid, weekdayShortLabel, type LocalDate, type YearMonth } from "../lib/dates.ts";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/** Sunday's name is the red of a holiday and Saturday's the blue; the others are the quiet text. */
const WEEKDAY_COLOUR: Readonly<Record<number, string>> = { 0: "text-holiday", 6: "text-saturday" };

/** The gap between one day tile and the next, in px: there is no line between days (D60). */
export const TILE_GAP = 3;

/** The shape of a day tile: 12px corners (`control`), cut at its edge. Its face is `CELL_FACE`, or the chosen one. */
export const CELL_FRAME = "min-h-0 overflow-hidden rounded-control";
/** The face of a day tile that is not chosen. */
export const CELL_FACE = "bg-tile";

/** The names of the weekdays over the seven columns of a month, Sunday first. */
export function WeekdayRow({ className }: { readonly className?: string }) {
  return (
    <div aria-hidden className={`grid grid-cols-7 px-0.5 pb-1 ${className ?? ""}`}>
      {WEEKDAYS.map((weekday) => (
        <span
          key={weekday}
          className={`flex h-7 items-center justify-center text-caption font-medium ${WEEKDAY_COLOUR[weekday] ?? "text-muted-foreground"}`}
        >
          {weekdayShortLabel(weekday)}
        </span>
      ))}
    </div>
  );
}

/**
 * The weeks of a month as day tiles, Sunday first, the weeks the month has (no empty row for a month that has fewer).
 * `tile` is the height of a tile: a number of px, or a CSS length for a frame that is drawn before it is measured.
 * `renderDay` gets the tile's height in px when it is a number (0 otherwise).
 */
export function MonthTiles({
  month,
  tile,
  renderDay,
}: {
  readonly month: YearMonth;
  readonly tile: number | string;
  readonly renderDay: (date: LocalDate, height: number) => ReactNode;
}) {
  const weeks = monthGrid(month);
  return (
    <div
      style={{ gridAutoRows: typeof tile === "number" ? `${tile}px` : tile }}
      className="grid grid-cols-7 gap-[3px] px-0.5"
    >
      {weeks
        .flat()
        .map((date, index) =>
          date === undefined ? (
            <div key={`blank-${index}`} aria-hidden />
          ) : (
            <Fragment key={date}>{renderDay(date, typeof tile === "number" ? tile : 0)}</Fragment>
          ),
        )}
    </div>
  );
}
