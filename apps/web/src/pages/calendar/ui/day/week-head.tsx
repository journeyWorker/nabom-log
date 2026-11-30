import type { LocalDate } from "~/shared/lib/dates.ts";
import { MonthSteps } from "~/widgets/day-calendar/index.ts";
import { AppBar } from "~/shared/ui/index.ts";
import { formatWeekTitle, stepWeek } from "../../model/week.ts";

/** The head of the day tab: the week's name, and the one well pill of the steps to the week before and after with `오늘` when the day is not today. */
export function WeekHead({
  date,
  today,
  onGo,
}: {
  readonly date: LocalDate;
  readonly today: LocalDate;
  readonly onGo: (target: LocalDate) => void;
}) {
  return (
    <AppBar
      title={formatWeekTitle(date)}
      compact
      actions={
        <MonthSteps
          unit="week"
          away={date !== today}
          onStep={(by) => onGo(stepWeek(date, by))}
          onToday={() => onGo(today)}
        />
      }
    />
  );
}
