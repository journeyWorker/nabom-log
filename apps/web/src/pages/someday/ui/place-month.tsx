import { useMemo, useState } from "react";
import { datedEntries, entriesByDay, usePlanSnapshot } from "~/entities/plan-item/index.ts";
import { CellWeather, newsWords, useCellWeather } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  firstDayOf,
  formatMonthTitle,
  formatShort,
  lastDayOf,
  monthGrid,
  monthOf,
  partsOf,
  shiftMonth,
  todayOf,
  weekdayShortLabel,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { cx } from "~/shared/lib/cx.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { IconButton, Pressable } from "~/shared/ui/index.ts";

/** The most dots a day shows for its plans. */
const MAX_DOTS = 3;

/**
 * The small month of the place screen: each day with a dot for each plan on it (three at most), the day chosen outlined,
 * a day that is over dimmed and not pressed, and the name of the event the held to-do hangs on under its day. A press on
 * a day chooses it (the axis under the month is that day's). The month steps with `‹ ›` and starts at the chosen day's.
 * A day is also a place a row is dropped on (`data-place-day`), which puts it there with no time.
 */
export function PlaceMonth({
  day,
  event,
  onPick,
}: {
  readonly day: LocalDate;
  /** The event the held to-do hangs on: its name stands under its day. */
  readonly event: { readonly title: string; readonly day: LocalDate } | undefined;
  readonly onPick: (day: LocalDate) => void;
}) {
  const [month, setMonth] = useState<YearMonth>(monthOf(day));
  /* the month follows a day that was chosen outside it (a row dwelt over a day, an address) */
  const [seen, setSeen] = useState(day);
  if (seen !== day) {
    setSeen(day);
    setMonth(monthOf(day));
  }
  const today = todayOf();
  const { snapshot } = usePlanSnapshot(firstDayOf(month), lastDayOf(month));
  const byDay = useMemo(() => entriesByDay(datedEntries(snapshot)), [snapshot]);
  const weeks = useMemo(() => monthGrid(month), [month]);
  /* the days the forecast says rain or snow for (the ten days from today): marked as on the calendar */
  const marks = useCellWeather();

  return (
    <div
      data-slot="place-month"
      role="group"
      aria-label={m.plan_place_month()}
      className="flex flex-col"
    >
      <div className="flex items-center justify-between">
        <p aria-live="polite" className="pl-1 text-label font-bold">
          {formatMonthTitle(month)}
        </p>
        <div className="flex">
          <IconButton
            variant="ghost"
            label={m.common_prev_month()}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <IconChevronLeft size={24} />
          </IconButton>
          <IconButton
            variant="ghost"
            label={m.common_next_month()}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <IconChevronRight size={24} />
          </IconButton>
        </div>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-caption text-muted-foreground">
        {Array.from({ length: 7 }, (_, weekday) => (
          <span key={weekday}>{weekdayShortLabel(weekday)}</span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {weeks.flat().map((date, at) => {
          if (date === undefined) return <span key={`blank-${at}`} />;
          const count = byDay.get(date)?.length ?? 0;
          const over = date < today;
          const chosen = date === day;
          const tag = event?.day === date ? event.title : undefined;
          const news = marks.get(date);
          return (
            <Pressable
              key={date}
              data-place-day={over ? undefined : date}
              disabled={over}
              aria-pressed={chosen}
              aria-label={`${count > 0 ? m.plan_place_day_cell({ date: formatShort(date), count }) : m.plan_place_day_cell_empty({ date: formatShort(date) })}${tag === undefined ? "" : `, ${tag}`}${news === undefined ? "" : `, ${newsWords(news)}`}`}
              onClick={() => onPick(date)}
              className={cx(
                "relative flex aspect-square min-h-11 flex-col items-center justify-start gap-0.5 rounded-full py-1 text-body",
                /* the one shape of a month that is picked from (C-632): the chosen day is a round with the ink line, today the green face */
                chosen ? "selected-mark" : date === today && "bg-primary text-primary-foreground",
                over && "text-muted-foreground opacity-40",
              )}
            >
              <span className="tabular">{partsOf(date).day}</span>
              <span aria-hidden className="flex h-1.5 gap-0.5">
                {Array.from({ length: Math.min(count, MAX_DOTS) }, (_, dot) => (
                  <span key={dot} className="size-1 rounded-full bg-current" />
                ))}
              </span>
              {tag !== undefined && (
                <span aria-hidden className="max-w-full truncate px-0.5 text-caption font-bold">
                  {tag}
                </span>
              )}
              <CellWeather kind={news} />
            </Pressable>
          );
        })}
      </div>
    </div>
  );
}
