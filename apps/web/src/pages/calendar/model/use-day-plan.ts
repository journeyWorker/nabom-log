import { usePlanSnapshot, type SnapshotResult } from "~/entities/plan-item/index.ts";
import { firstFailure, type ReadFailure } from "~/shared/api/index.ts";
import { firstDayOf, lastDayOf, monthOf, type LocalDate } from "~/shared/lib/dates.ts";

export interface DayPlan {
  /** The day's own read, or the month's when the day's cannot come and the month already holds it. */
  readonly result: SnapshotResult;
  /** What is drawn was read earlier and cannot be refreshed now, and why: no answer came (no connection), or the server answered with a failure. */
  readonly lastSeen: ReadFailure | undefined;
  /** Nothing of the day can be read, and nothing was read before. */
  readonly unreachable: boolean;
  readonly refetch: () => void;
}

/**
 * The plans of one day, for the day's page and for a row's page: the month already holds this day, so when the day's
 * own read cannot come, that is what was last seen. With no connection what is drawn is what was last seen, whether or
 * not a read has failed yet.
 */
export function useDayPlan(date: LocalDate, online: boolean): DayPlan {
  const own = usePlanSnapshot(date, date);
  /* the month is asked only when the day's own read could not come: otherwise it is a second read of the same plans (what it already holds is still used) */
  const month = usePlanSnapshot(firstDayOf(monthOf(date)), lastDayOf(monthOf(date)), {
    enabled: own.status === "error",
  });
  const fallback = own.status !== "success" && month.status === "success";
  const result = own.status === "success" || !fallback ? own : month;
  return {
    result,
    lastSeen:
      result.status === "success"
        ? firstFailure(
            result.failure,
            fallback ? own.failure : undefined,
            online ? undefined : "unreachable",
          )
        : undefined,
    unreachable: result.status === "error" || (result.status === "pending" && !online),
    refetch: own.refetch,
  };
}
