import { m } from "~/shared/i18n/index.ts";
import { addDays, formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { IconChevronRight } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";

/**
 * The line under the end of the day's axis (C-651): the next day is one press away. The day is one axis and the next one
 * is not run on after it (D65), so what lies past the last line is a place to go and not an empty page: the line says so and
 * names the day.
 */
export function NextDay({
  date,
  onGo,
}: {
  readonly date: LocalDate;
  readonly onGo: (day: LocalDate) => void;
}) {
  const next = addDays(date, 1);
  return (
    <Pressable
      data-slot="next-day"
      onClick={() => onGo(next)}
      className="mx-margin flex h-row items-center justify-between gap-2 rounded-chip px-2 text-label font-medium text-muted-foreground"
    >
      <span>{m.day_next_day()}</span>
      <span className="tabular flex items-center gap-1">
        {formatShortWeekday(next)}
        <IconChevronRight size={20} />
      </span>
    </Pressable>
  );
}
