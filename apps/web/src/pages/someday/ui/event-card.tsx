import type { Category } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort, formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { daysUntil, type EventCard as Card } from "../model/use-events.ts";
import { TILE } from "./tile-group.tsx";

/** An event is butter, an important plan sky; a red day has no kind and stands on the grey tile. */
const FACE: Readonly<Record<Category, string>> = {
  todo: "bg-kind-todo-soft",
  appointment: "bg-kind-appointment-soft",
  anniversary: "bg-kind-anniversary-soft",
  important: "bg-kind-important-soft",
  fixed: "bg-kind-fixed-soft",
};

const INK: Readonly<Record<Category, string>> = {
  todo: "text-kind-todo-ink",
  appointment: "text-kind-appointment-ink",
  anniversary: "text-kind-anniversary-ink",
  important: "text-kind-important-ink",
  fixed: "text-kind-fixed-ink",
};

/** `D-17`, `오늘`, or `진행 중` once a stretch of days has begun. */
const waitingOf = (days: number): string =>
  days > 0
    ? m.someday_event_dday({ days })
    : days === 0
      ? m.someday_event_today()
      : m.someday_event_going();

/**
 * One card of the 이벤트 group (an event, an important plan or a red day): the title and how long to wait (`D-17`), the day or the days, and how the preparing goes
 * (`준비 3/4`, and how many of what is left is on no day yet). A press opens the event's page.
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
    <li className={`${TILE} ${category === undefined ? "bg-tile" : FACE[category]}`}>
      <Pressable
        {...openerProps(key)}
        aria-label={m.someday_event_open({ title })}
        onClick={onOpen}
        className="flex min-h-row w-full flex-col gap-0.5 rounded-none px-4 py-3 text-left transition-colors duration-instant ease-out hover:bg-card/50 active:bg-card/50 focus-visible:ring-inset motion-reduce:transition-none"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="line-clamp-2 min-w-0 break-words text-body font-bold">{title}</span>
          <span
            className={`tabular shrink-0 text-label font-bold ${category === undefined ? "text-foreground" : INK[category]}`}
          >
            {waitingOf(daysUntil(card, todayOf()))}
          </span>
        </span>
        <span className="tabular text-caption text-muted-foreground">{when}</span>
        {preparing !== undefined && (
          <span className="tabular text-caption text-muted-foreground">{preparing}</span>
        )}
      </Pressable>
    </li>
  );
}
