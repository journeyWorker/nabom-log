import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatFullDate, todayOf, weekdayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { AppBar, Columns, MonthStepsFrame, Skeleton } from "~/shared/ui/index.ts";
import { formatWeekTitle, weekOf } from "../model/week.ts";
import { DateLine } from "./day/date-line.tsx";
import { WEEK_DAY, WeekDayFace } from "./day/week-strip.tsx";

/** The day tab's frame: the window between the top and the tab bar under 600px, the main column's height from 600px. */
export const DAY_FRAME =
  "relative flex h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom))] flex-col two:h-auto two:min-h-0 two:flex-1";

/**
 * The day's own paper while the app opens on it: the head that names the week with its steps, the seven days of the
 * week, the date line, and the place of the hours under them, in the places and at the heights the day puts them
 * (`WeekHead`, `WeekStrip`, `DateLine`), so what comes is the same frame filled in. The hours are left empty: the day
 * draws its band and its axis together once they are read (`DayPage`), so no skeleton of rows stands where hours will be.
 * Nothing here is pressed; the week's days and the steps are where the day will put them.
 */
export function DayPending({ date }: { readonly date: LocalDate }) {
  const today = todayOf();
  return (
    <Columns side={<div aria-hidden className="flex-1" />}>
      <main aria-busy aria-label={formatFullDate(date)} className={DAY_FRAME}>
        <AppBar title={formatWeekTitle(date)} compact actions={<MonthStepsFrame />} />
        <div aria-hidden className="grid shrink-0 grid-cols-7 gap-[3px] px-0.5">
          {weekOf(date).map((day) => (
            <div key={day} className={cx(WEEK_DAY, day === date && "selected-mark")}>
              <WeekDayFace day={day} today={today} red={weekdayOf(day) === 0} />
            </div>
          ))}
        </div>
        <DateLine
          date={date}
          holiday={undefined}
          summary={undefined}
          face={<Skeleton aria-hidden className="h-target w-28 shrink-0 rounded-full" />}
        />
        {date <= today && (
          <Skeleton aria-hidden className="mx-margin mb-2 h-target w-28 rounded-chip" />
        )}
        <div role="status" aria-label={m.common_loading()} className="min-h-0 flex-1" />
      </main>
    </Columns>
  );
}
