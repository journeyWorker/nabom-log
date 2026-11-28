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

/** The pencil frame of one day: tall enough for its date and the six places of a sticker (2 by 3). */
export const CELL_FRAME = "min-h-28 border-r border-b border-border";

/**
 * A month as the paper draws it: the weekday names over a Sunday-first frame of days. It takes the height it is given,
 * split between the weeks. The calendar fills the days; the frame shown while the app opens leaves them empty.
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
    <div role="group" aria-label={label} aria-busy={busy} className="flex flex-1 flex-col px-0.5">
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
      <div className="grid flex-1 grid-cols-7 border-t border-l border-border">
        {monthGrid(month)
          .flat()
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

/**
 * The room of the two lines the first month of an account may hold under its grid (`오늘 일정 추가` and the smaller
 * `기록 가져오기`), kept while the month is read so that the grid is the size it will be when they come, and does not
 * shrink by their height after the first draw. Both the frame shown while the app opens and the calendar's own wait use it.
 */
export function StartPlace() {
  return (
    <div aria-hidden className="flex flex-col gap-1">
      <div className="h-row" />
      <div className="min-h-target" />
    </div>
  );
}
