import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { AppBar, Button, IconButton } from "~/shared/ui/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { formatWeekTitle, stepWeek } from "../../model/week.ts";

/** The head of the day tab: the week's name, `오늘` when the day is not today, and the steps to the week before and after. */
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
        <div className="flex shrink-0 items-center">
          {date !== today && (
            <Button
              variant="ghost"
              size="touch"
              className="min-w-target px-2"
              onClick={() => onGo(today)}
            >
              {m.common_today()}
            </Button>
          )}
          <IconButton
            variant="ghost"
            label={m.day_week_prev()}
            onClick={() => onGo(stepWeek(date, -1))}
          >
            <IconChevronLeft size={24} />
          </IconButton>
          <IconButton
            variant="ghost"
            label={m.day_week_next()}
            onClick={() => onGo(stepWeek(date, 1))}
          >
            <IconChevronRight size={24} />
          </IconButton>
        </div>
      }
    />
  );
}
