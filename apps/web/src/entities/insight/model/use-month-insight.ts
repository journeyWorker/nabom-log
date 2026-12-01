import { useQuery } from "@tanstack/react-query";
import {
  call,
  insightsList,
  queryKeyOf,
  readFailureOf,
  type ReadFailure,
  type Insight,
} from "~/shared/api/index.ts";
import { todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { monthInput, type Include } from "./queries.ts";

export interface MonthInsightResult {
  /** The month as the server counts it; absent while it is read or when it cannot be. Never another month's. */
  readonly insight: Insight | undefined;
  readonly status: "pending" | "error" | "success";
  /** The answer on screen was read earlier and cannot be refreshed now, and why (`readFailureOf`). */
  readonly stale: ReadFailure | undefined;
  /** A read of the month is on its way (also when one is shown). */
  readonly fetching: boolean;
  readonly refetch: () => void;
}

/**
 * The numbers of one month as of today, with the blocks asked for. What is not on the server yet is not in them: a
 * write of this device shows when the month is read again. A closed app shows the last month it read.
 */
export const useMonthInsight = (
  month: YearMonth,
  include: ReadonlyArray<Include>,
): MonthInsightResult => {
  const input = monthInput(month, todayOf(), include);
  const query = useQuery({
    queryKey: queryKeyOf(insightsList, input),
    queryFn: ({ signal }) => call(insightsList, input, signal),
  });
  const failed = query.isError;
  const status = query.data !== undefined ? "success" : failed ? "error" : "pending";
  return {
    insight: query.data?.items[0],
    status,
    stale: status === "success" ? readFailureOf(query) : undefined,
    fetching: query.isFetching,
    refetch: () => void query.refetch(),
  };
};
