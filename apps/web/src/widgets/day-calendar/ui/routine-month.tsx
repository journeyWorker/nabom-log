import type { RoutineColor } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, weekdayOf } from "~/shared/lib/dates.ts";
import { DayCalendar } from "./day-calendar.tsx";

/** The color of the ring of each routine color: the mark color of the sticker of the same color. */
const RING: Readonly<Record<RoutineColor, string>> = {
  green: "var(--kind-todo-mark)",
  coral: "var(--kind-appointment-mark)",
  yellow: "var(--kind-anniversary-mark)",
  blue: "var(--kind-important-mark)",
  purple: "var(--kind-fixed-mark)",
};

/**
 * The calendar as a routine would fall on it: a ring of the routine's color on each day after today whose weekday is
 * chosen, and a ring on each day the routine was done. It follows the weekdays as they are pressed. It is only looked at (nothing in it is pressed) and it is the
 * same calendar as the calendar tab's, so the days that are written already are seen under the rings.
 */
export function RoutineMonth({
  days,
  color,
  routineId,
}: {
  readonly days: ReadonlyArray<number>;
  readonly color: RoutineColor;
  /** The routine that is changed: the days it was done are shown in its color. None for a routine that is not made yet. */
  readonly routineId?: string | undefined;
}) {
  const today = todayOf();
  return (
    <div className="flex flex-col gap-1">
      <p className="text-label font-bold">{m.routine_month_label()}</p>
      <DayCalendar
        mode="look"
        label={m.routine_month_label()}
        height={288}
        overlay={(date, { stickers }) =>
          (date > today && days.includes(weekdayOf(date))) ||
          (routineId !== undefined &&
            stickers.some((sticker) => sticker.routineId === routineId)) ? (
            <span
              aria-hidden
              style={{ borderColor: RING[color] }}
              className="pointer-events-none absolute inset-0 rounded-control border-2"
            />
          ) : null
        }
      />
    </div>
  );
}
