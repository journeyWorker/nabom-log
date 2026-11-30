import type { RoutineState } from "@nabom/domain";
import { useState } from "react";
import { RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { YearMonth } from "~/shared/lib/dates.ts";
import { Progress } from "~/shared/ui/index.ts";
import { useCountUp } from "~/shared/ui/motion/index.ts";

/** One routine's numbers in the month. */
export interface RoutineRow {
  readonly routineId: string;
  readonly stuck: number;
  readonly occurrences: number;
  readonly done: number;
}

/** A routine's stickers out of its days, as a share (0 to 100); a routine with no weekday has none. */
const shareOf = (row: RoutineRow): number =>
  row.occurrences === 0 ? 0 : (row.stuck / row.occurrences) * 100;

function Bar({
  routine,
  row,
  before,
}: {
  readonly routine: RoutineState;
  readonly row: RoutineRow;
  /** What the routine had in the month the person stepped from: the bar and the number go from there. */
  readonly before: RoutineRow | undefined;
}) {
  const share = useCountUp(shareOf(row), before === undefined ? undefined : shareOf(before));
  const stuck = Math.round(useCountUp(row.stuck, before?.stuck));
  const words =
    row.occurrences === 0
      ? m.growth_routine_done({ name: routine.name, days: row.done })
      : m.growth_routine_row({ name: routine.name, stuck, occurrences: row.occurrences });
  const line = (
    <span className="flex w-full items-center gap-2">
      <RoutineDot color={routine.color} />
      <span className="tabular text-body">{words}</span>
    </span>
  );
  return (
    <li>
      {/* a routine with no weekday has no days to fill: only the number of days it was done */}
      {row.occurrences === 0 ? (
        line
      ) : (
        <Progress value={share} aria-label={words} className="gap-1.5">
          {line}
        </Progress>
      )}
    </li>
  );
}

/**
 * The routines card's rows: each routine's sticker color and its numbers, and a bar of Avara's `progress` (bar) as long
 * as its stickers are of its days. Stepping to another month (the person's doing) draws the bars and the numbers from
 * what the month before had to what this one has in 200ms (`useCountUp`); the first month drawn, and a value that comes
 * late, is simply there (D40, D83).
 */
export function RoutineBars({
  month,
  rows,
  before,
  routines,
}: {
  readonly month: YearMonth;
  readonly rows: ReadonlyArray<RoutineRow>;
  /** The rows of the month the person stepped from (`useStepFrom`). */
  readonly before: ReadonlyArray<RoutineRow> | undefined;
  readonly routines: ReadonlyMap<string, RoutineState>;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => {
        const routine = routines.get(row.routineId);
        if (routine === undefined) return null;
        return (
          <Bar
            key={`${month}-${row.routineId}`}
            routine={routine}
            row={row}
            before={before?.find((each) => each.routineId === row.routineId)}
          />
        );
      })}
    </ul>
  );
}

/**
 * The rows the routines card last drew for another month, kept by the screen through the read of the next month (the
 * card is a frame while it reads): what the bars go from when the person has stepped. `rows` is the month's read as it
 * came (the same array until it is read again), undefined while it is read; the first month has nothing before it.
 */
export function useStepFrom(
  month: YearMonth,
  rows: ReadonlyArray<RoutineRow> | undefined,
): ReadonlyArray<RoutineRow> | undefined {
  const [seen, setSeen] = useState<{ month: YearMonth; rows: ReadonlyArray<RoutineRow> }>();
  const [before, setBefore] = useState<ReadonlyArray<RoutineRow>>();
  if (rows !== undefined && (seen?.month !== month || seen.rows !== rows)) {
    if (seen !== undefined && seen.month !== month) setBefore(seen.rows);
    setSeen({ month, rows });
  }
  return seen?.month === month ? before : undefined;
}
