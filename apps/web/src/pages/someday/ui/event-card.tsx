import { KIND_CHIP } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort, formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Badge, Item } from "~/shared/ui/index.ts";
import { daysUntil, type EventCard as Card } from "../model/use-events.ts";
import { TILE } from "./tile-group.tsx";

/** `D-17`, `오늘`, or `진행 중` once a stretch of days has begun. */
const waitingOf = (days: number): string =>
  days > 0
    ? m.someday_event_dday({ days })
    : days === 0
      ? m.someday_event_today()
      : m.someday_event_going();

/**
 * One line of the 다가오는 날 group (an event, an important plan or a red day), Avara's `item` with a `ui-badge`: the title,
 * under it the day or the days and how the preparing goes (`준비 3/4`, and how many of what is left is on no day yet), and
 * at the end how long to wait (`D-17`) on the kind's pale face in its ink (D71; a red day has no kind and its tag is the
 * tile's). A press opens the event's page.
 */
export function EventCard({ card, onOpen }: { readonly card: Card; readonly onOpen: () => void }) {
  const { key, title, category, day, lastDay, total, done, unplaced } = card;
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
    <li className={TILE}>
      <Item
        {...openerProps(key)}
        aria-label={m.someday_event_open({ title })}
        onClick={onOpen}
        title={title}
        description={preparing === undefined ? when : `${when} · ${preparing}`}
        actions={
          <Badge
            variant="secondary"
            className={category === undefined ? undefined : KIND_CHIP[category]}
          >
            {waitingOf(daysUntil(card, todayOf()))}
          </Badge>
        }
      />
    </li>
  );
}
