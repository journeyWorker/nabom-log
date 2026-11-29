import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";
import type { UpcomingDay } from "../model/upcoming.ts";

const awayText = (away: number): string =>
  away === 0
    ? m.calendar_upcoming_today()
    : away === 1
      ? m.calendar_upcoming_tomorrow()
      : m.calendar_upcoming_away({ count: away });

/**
 * `다가오는 날`: the events, important plans and red days of the next 30 days, three at most, under the calendar, past the foot of the first screen (it is
 * seen by scrolling the calendar up: its top is where the tab bar ends, so no line of it shows behind the bar). A row opens that day. With none there is nothing here, not even the name.
 */
export function Upcoming({
  days,
  onOpen,
}: {
  readonly days: ReadonlyArray<UpcomingDay>;
  readonly onOpen: (date: LocalDate) => void;
}) {
  if (days.length === 0) return null;
  return (
    <section
      aria-label={m.calendar_upcoming_title()}
      className="flex flex-col px-page pt-[max(1rem,calc(var(--bar-room,0px)+env(safe-area-inset-bottom)))]"
    >
      <h2 className="text-title font-bold">{m.calendar_upcoming_title()}</h2>
      <ul className="flex flex-col">
        {days.map((day) => (
          <li key={day.key} className="border-b border-border last:border-b-0">
            <Pressable
              onClick={() => onOpen(day.date)}
              className="tabular flex h-row w-full items-center gap-3 rounded-none text-left text-body"
            >
              <span className="w-20 shrink-0 text-muted-foreground">
                {formatShortWeekday(day.date)}
              </span>
              <span className="min-w-0 flex-1 truncate">{day.title}</span>
              <span className="shrink-0 text-label font-bold text-primary-text">
                {awayText(day.away)}
              </span>
            </Pressable>
          </li>
        ))}
      </ul>
    </section>
  );
}
