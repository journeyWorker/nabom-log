import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { useLineDraft } from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { AddLine } from "~/shared/ui/index.ts";
import { TITLE_MAX } from "../model/schedule-fields.ts";

/**
 * `일정 추가` at the end of the day's list (or, in the timetable, of the band of what has no time): the one line every list
 * is written on (`AddLine`, D70). A title and Enter make an all-day plan on that day, the last row of the list, and the
 * field is empty again with the focus where it was, for the next one
 * (three titles, three Enters, three lines). An empty title and Enter do nothing, and say nothing. There is no `자세히`:
 * what a plan has besides its title (a repeat, a note) is put in on its own page, once it is made (D47). `rows` is how many
 * lines the day has: when it changes, the focused field is scrolled to again, because the new line pushed it down.
 */
export function DayAddLine({
  date,
  rows,
  onAdded,
}: {
  readonly date: LocalDate;
  readonly rows: number;
  /** A line was written: the band opens out what it had folded, so the new line is seen where it was put (at the end). */
  readonly onAdded: () => void;
}) {
  const actions = useScheduleActions();
  const writing = useLineDraft(`day:${date}`);
  return (
    <ul>
      <AddLine
        label={m.day_add()}
        draft={writing}
        rows={rows}
        maxLength={TITLE_MAX}
        onAdd={(title) => {
          onAdded();
          return actions.add({ title, category: "todo", on: date });
        }}
      />
    </ul>
  );
}
