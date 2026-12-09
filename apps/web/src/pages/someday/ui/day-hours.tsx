import { useMemo } from "react";
import {
  blockBox,
  datedEntries,
  HourAxis,
  KIND_CHIP,
  rowsOn,
  spanOf,
  usePlanSnapshot,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { makeTime, type ClockTime } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/**
 * The hours of one day, to press a free place in, on the day's own axis (`HourAxis`: from the hour the day begins at):
 * each hour gives its start (`onPick`), and the plans the day has at a time stand over the hours in their kinds' faces,
 * as on the day tab, so the free places are seen. It reads the day itself.
 */
export function DayHours({
  date,
  disabled = false,
  onPick,
}: {
  readonly date: LocalDate;
  /** The hours take no press (the plan has no title yet): they are faded. */
  readonly disabled?: boolean;
  readonly onPick: (start: ClockTime) => void;
}) {
  const { snapshot } = usePlanSnapshot(date, date);
  const busy = useMemo(
    () =>
      rowsOn(datedEntries(snapshot), date).flatMap((entry) =>
        entry.when?.kind === "timed" && entry.state !== "postponed"
          ? [{ key: entry.key, title: entry.title, category: entry.category, ...entry.when }]
          : [],
      ),
    [snapshot, date],
  );
  return (
    <HourAxis
      date={date}
      label={m.day_axis()}
      slotLabel={(hour) => m.day_slot({ hour })}
      disabled={disabled}
      faded
      onPress={(hour) => onPick(makeTime(hour % 24, 0))}
    >
      <ul className="absolute inset-y-0 right-margin left-14">
        {busy.map((block) => {
          const { start, end } = spanOf(block.start, block.end);
          return (
            <li
              key={block.key}
              style={blockBox(start, end, 0, 1)}
              className={cx(
                "absolute flex flex-col justify-center overflow-hidden rounded-surface px-3 text-caption font-bold",
                KIND_CHIP[block.category],
              )}
            >
              <span className="truncate">{block.title}</span>
            </li>
          );
        })}
      </ul>
    </HourAxis>
  );
}
