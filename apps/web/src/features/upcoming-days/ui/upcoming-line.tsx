import { KIND_CHIP } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort, formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Badge, Item } from "~/shared/ui/index.ts";
import { awayText, daysBetween, type UpcomingLineData } from "../model/upcoming.ts";

/** `D-17`, `오늘`, `내일` (the words of the calendar's head), or `진행 중` once a stretch of days has begun. */
const waitingOf = (days: number): string => (days < 0 ? m.someday_event_going() : awayText(days));

/**
 * One line of the days that are coming (an event, an important plan or a red day), Avara's `item` with a `ui-badge`: the
 * title, under it the day or the days and how the preparing goes (`준비 3/4`, and how many of what is left is on no day
 * yet), and at the end how long to wait (`D-17`) on the kind's pale face in its ink (D71; a red day has no kind and its tag
 * is the tile's). A press opens what it stands for. It is the one line of the 할 일 tab's card and of the sheet that has all
 * of them (D66), the body of a line of a `ReorderList`, after its handle.
 */
export function UpcomingLine({
  line,
  onOpen,
}: {
  readonly line: UpcomingLineData;
  readonly onOpen: () => void;
}) {
  const { key, title, category, day, lastDay, total, done, unplaced } = line;
  const when =
    lastDay === day
      ? formatShortWeekday(day)
      : m.someday_event_span({ from: formatShort(day), to: formatShort(lastDay) });
  const preparing =
    total === 0
      ? undefined
      : unplaced > 0
        ? m.someday_event_prep_unplaced({ done, total, count: unplaced })
        : m.someday_event_prep({ done, total });
  return (
    <Item
      {...openerProps(key)}
      aria-label={m.someday_event_open({ title })}
      onClick={onOpen}
      className="min-w-0 flex-1"
      title={title}
      description={preparing === undefined ? when : `${when} · ${preparing}`}
      actions={
        <Badge
          variant="secondary"
          className={category === undefined ? undefined : KIND_CHIP[category]}
        >
          {waitingOf(daysBetween(todayOf(), day))}
        </Badge>
      }
    />
  );
}
