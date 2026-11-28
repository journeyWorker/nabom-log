import { useMemo } from "react";
import { datedEntries, rowsOn, usePlanSnapshot } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { hoursAndMinutes, makeTime, type ClockTime } from "~/shared/lib/clock.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** An hour's row is the 44px target. */
const HOUR_PX = 44;

const hourName = (hour: number): string =>
  m.day_hour({
    meridiem: (hour >= 12 ? m.time_pm : m.time_am)(),
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/**
 * The hours of one day, to press a free place in: each hour is a button that gives its start (`onPick`), and the plans
 * the day has at a time are drawn over the hours, faint, so the free places are seen. It reads the day itself.
 */
export function DayHours({
  date,
  onPick,
}: {
  readonly date: LocalDate;
  readonly onPick: (start: ClockTime) => void;
}) {
  const { snapshot } = usePlanSnapshot(date, date);
  const busy = useMemo(
    () =>
      rowsOn(datedEntries(snapshot), date).flatMap((entry) =>
        entry.when?.kind === "timed" && entry.state !== "postponed"
          ? [{ key: entry.key, title: entry.title, ...entry.when }]
          : [],
      ),
    [snapshot, date],
  );
  return (
    <div className="relative">
      {HOURS.map((hour) => (
        <Pressable
          key={hour}
          aria-label={m.day_slot({ hour: hourName(hour) })}
          onClick={() => onPick(makeTime(hour, 0))}
          style={{ height: HOUR_PX }}
          className="flex w-full items-start rounded-none border-t border-dashed border-border text-left focus-visible:ring-inset"
        >
          <span
            aria-hidden
            className="tabular w-16 shrink-0 pt-1 text-caption text-muted-foreground"
          >
            {hourName(hour)}
          </span>
        </Pressable>
      ))}
      {busy.map((block) => {
        const from = hoursAndMinutes(block.start);
        const begin = from.h * 60 + from.m;
        const given = block.end === undefined ? undefined : hoursAndMinutes(block.end);
        const finish =
          given !== undefined && given.h * 60 + given.m > begin
            ? given.h * 60 + given.m
            : begin + 60;
        const top = (begin / 60) * HOUR_PX;
        const height = Math.max(((finish - begin) / 60) * HOUR_PX, 20);
        return (
          <div
            key={block.key}
            style={{ top, height }}
            className="pointer-events-none absolute right-0 left-16 overflow-hidden rounded-surface bg-tile px-3 py-0.5 text-caption text-muted-foreground opacity-80"
          >
            <span className="line-clamp-1">{block.title}</span>
          </div>
        );
      })}
    </div>
  );
}
