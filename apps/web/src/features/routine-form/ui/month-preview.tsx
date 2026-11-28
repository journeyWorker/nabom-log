import type { RoutineColor } from "@nabom/domain";
import { useMemo } from "react";
import { m } from "~/shared/i18n/index.ts";
import {
  monthGrid,
  monthOf,
  partsOf,
  todayOf,
  weekdayOf,
  weekdayShortLabel,
} from "~/shared/lib/dates.ts";

/** The color of the ring of each routine color: the mark color of the sticker of the same color. */
const RING: Readonly<Record<RoutineColor, string>> = {
  green: "var(--kind-todo-mark)",
  coral: "var(--kind-appointment-mark)",
  yellow: "var(--kind-anniversary-mark)",
  blue: "var(--kind-important-mark)",
  purple: "var(--kind-fixed-mark)",
};

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/**
 * This month as the routine would fall on it: a ring of the routine's color on each day after today whose weekday is
 * chosen. It follows the weekdays as they are pressed, so the person sees which days the routine will be on while they
 * choose. It is only to look at: nothing in it is pressed.
 */
export function MonthPreview({
  days,
  color,
}: {
  readonly days: ReadonlyArray<number>;
  readonly color: RoutineColor;
}) {
  const today = todayOf();
  const weeks = useMemo(() => monthGrid(monthOf(today)), [today]);
  return (
    <div role="img" aria-label={m.routine_month_label()} className="flex flex-col gap-1">
      <p className="text-label font-bold">{m.routine_month_label()}</p>
      <div className="grid grid-cols-7 text-center text-caption text-muted-foreground">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekdayShortLabel(weekday)}</span>
        ))}
      </div>
      {weeks.map((week, index) => (
        <div key={index} className="grid grid-cols-7 text-center">
          {week.map((day, place) => {
            const ringed = day !== undefined && day > today && days.includes(weekdayOf(day));
            return (
              <span
                key={day ?? `blank-${place}`}
                className="tabular mx-auto flex size-8 items-center justify-center rounded-full border-2 border-transparent text-caption"
                style={ringed ? { borderColor: RING[color] } : undefined}
              >
                {day === undefined ? "" : partsOf(day).day}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
