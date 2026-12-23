import { useQuery, useQueryClient } from "@tanstack/react-query";
import { readFailureOf, type ReadFailure, type Insight } from "~/shared/api/index.ts";
import { todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { useReadOutdated } from "~/shared/outbox/index.ts";
import { monthQuery, type Include } from "./queries.ts";
import { insightStands, unseenWrites } from "./reread-album.ts";

export interface MonthInsightResult {
  /** The month as the server counts it; absent while it is read or when it cannot be. Never another month's. */
  readonly insight: Insight | undefined;
  readonly status: "pending" | "error" | "success";
  /** The answer on screen was read earlier and cannot be refreshed now, and why (`readFailureOf`). */
  readonly stale: ReadFailure | undefined;
  /** The server has applied a write of photos, days or emotions the answer does not have. */
  readonly outdated: boolean;
  /** The answer when it may still be drawn: none while what the writes changed has to be read. */
  readonly current: Insight | undefined;
  /** A read of the month is on its way (also when one is shown). */
  readonly fetching: boolean;
  /** The latest read failed and none is on its way. */
  readonly failed: boolean;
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
  const options = monthQuery(month, todayOf(), include);
  const query = useQuery(options);
  const client = useQueryClient();
  const outdated = useReadOutdated(options.queryKey);
  const insight = query.data?.items[0];
  const writes = outdated ? unseenWrites(client, options.queryKey) : undefined;
  const status = query.data !== undefined ? "success" : query.isError ? "error" : "pending";
  return {
    insight,
    status,
    stale: status === "success" ? readFailureOf(query) : undefined,
    outdated,
    current:
      !outdated || (writes !== undefined && insightStands(insight, writes, month, include))
        ? insight
        : undefined,
    fetching: query.isFetching,
    failed: query.isError && !query.isFetching,
    refetch: () => void query.refetch(),
  };
};
