import { useLargeText } from "~/entities/day-record/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatFullDate, todayOf, weekdayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { AppBar, Columns, MonthStepsFrame } from "~/shared/ui/index.ts";
import { PendingBody } from "~/widgets/app-shell/index.ts";
import { useDayArrangement } from "../model/use-day-arrangement.ts";
import { formatWeekTitle, weekOf } from "../model/week.ts";
import { DateLine } from "./day/date-line.tsx";
import { WEEK_DAY, WeekDayFace } from "./day/week-strip.tsx";

/** The day tab's frame: the window between the top and the tab bar under 600px, the main column's height from 600px. */
export const DAY_FRAME =
  "relative flex h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom))] flex-col two:h-auto two:min-h-0 two:flex-1";

/**
 * The day's own paper while the app opens on it: the head that names the week with its steps, the seven days of the
 * week and the date line, in the places and at the heights the day puts them (`WeekHead`, `WeekStrip`, `DateLine`), so
 * what comes is the same frame filled in. What is not known yet is left empty at its height: the door to the look back
 * (its 44px place on the date's line), the choice of the view, and the hours under them, which the day draws together
 * once they are read (`DayPage`). No skeleton stands for any of them. Nothing here is pressed; the week's days and the
 * steps are where the day will put them. A device that shows the day as its hours opens past the head where the head
 * scrolls with the day: what scrolls is left empty, so no head is drawn there to be scrolled away.
 */
export function DayPending({ date }: { readonly date: LocalDate }) {
  const today = todayOf();
  const large = useLargeText();
  const arrangement = useDayArrangement();
  const past = usePrefs((prefs) => prefs.dayView) === "timetable" ? arrangement : "asIs";
  return (
    <Columns side={<div aria-hidden className="flex-1" />}>
      <main aria-busy aria-label={formatFullDate(date)} className={DAY_FRAME}>
        <AppBar
          title={formatWeekTitle(date)}
          compact
          {...(large ? { below: <MonthStepsFrame /> } : { actions: <MonthStepsFrame /> })}
        />
        {past !== "phone" && (
          <div aria-hidden className="grid shrink-0 grid-cols-7 gap-[3px] px-0.5">
            {weekOf(date).map((day) => (
              <div key={day} className={cx(WEEK_DAY, day === date && "selected-mark")}>
                <WeekDayFace day={day} today={today} red={weekdayOf(day) === 0} />
              </div>
            ))}
          </div>
        )}
        {past === "asIs" && (
          <DateLine
            date={date}
            holiday={undefined}
            summary={undefined}
            face={<span aria-hidden className="h-target shrink-0" />}
          />
        )}
        <PendingBody />
      </main>
    </Columns>
  );
}
