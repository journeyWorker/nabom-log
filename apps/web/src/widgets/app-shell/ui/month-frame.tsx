import { Fragment, type ReactNode } from "react";
import {
  monthGrid,
  weekdayShortLabel,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/** Sunday's name is the red of a holiday and Saturday's the blue; the others are the quiet text. */
const WEEKDAY_COLOUR: Readonly<Record<number, string>> = { 0: "text-holiday", 6: "text-saturday" };

/** The pencil frame of one day. The month is six rows that share the height they are given, so a cell holds what fits and cuts the rest (`min-h-0`). */
export const CELL_FRAME = "min-h-0 overflow-hidden border-r border-b border-border";

/** The rows of a month: always six, so the height of a cell is the same in a month of five weeks and of six (D42). */
const ROWS = 6;

/**
 * A month as the paper draws it: the weekday names over a Sunday-first frame of days, always six rows. It takes the
 * height it is given, split between the rows. The calendar fills the days; the frame shown while the app opens leaves them empty.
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
  readonly renderDay: (date: LocalDate) => ReactNode;
}) {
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
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 border-t border-l border-border">
        {[...monthGrid(month).flat(), ...Array.from({ length: ROWS * 7 }, () => undefined)]
          .slice(0, ROWS * 7)
          .map((date, index) =>
            date === undefined ? (
              <div key={`blank-${index}`} aria-hidden className={CELL_FRAME} />
            ) : (
              <Fragment key={date}>{renderDay(date)}</Fragment>
            ),
          )}
      </div>
    </div>
  );
}
