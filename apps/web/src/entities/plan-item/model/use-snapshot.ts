import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { call, callAll, MONTH_FRESH_MS, MONTH_GC_MS, queryKeyOf } from "~/shared/api/index.ts";
import {
  firstFailure,
  planItemsList,
  planSeriesExpand,
  readFailureOf,
  type ReadFailure,
} from "~/shared/api/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { applyPending } from "./overlay.ts";
import { stretchInput } from "./queries.ts";
import { useRepeatDaysCome } from "./repeat-days.ts";
import { EMPTY_SNAPSHOT, type Snapshot } from "./snapshot.ts";

export interface SnapshotResult {
  readonly snapshot: Snapshot;
  readonly status: "pending" | "error" | "success";
  /** The last try of a read failed, and why (`readFailureOf`); with `status` success what is drawn was read earlier and cannot be refreshed now. */
  readonly failure: ReadFailure | undefined;
  /** What is given is the read of the range asked before, kept while this one is read (another day or month was opened). */
  readonly placeholder: boolean;
  readonly refetch: () => void;
}

/**
 * The plans between two days: the server's answer with the writes still waiting on the device applied on top. A read that is
 * not `enabled` is not asked, and what it already holds (an earlier read, the cache kept on the device) is still given.
 */
export const usePlanSnapshot = (
  from: LocalDate,
  to: LocalDate,
  options: { readonly enabled?: boolean } = {},
): SnapshotResult => {
  const enabled = options.enabled ?? true;
  const viewer = useViewer();
  const itemsKey = queryKeyOf(planItemsList, stretchInput(from, to));
  const occurrencesKey = queryKeyOf(planSeriesExpand, {}).concat([from, to]);
  const items = useQuery({
    queryKey: itemsKey,
    queryFn: ({ signal }) => callAll(planItemsList, stretchInput(from, to), signal),
    placeholderData: (previous) => previous,
    enabled,
    gcTime: MONTH_GC_MS,
    staleTime: MONTH_FRESH_MS,
  });
  const occurrences = useQuery({
    queryKey: occurrencesKey,
    queryFn: ({ signal }) => call(planSeriesExpand, { from, to }, signal),
    placeholderData: (previous) => previous,
    enabled,
    gcTime: MONTH_GC_MS,
    staleTime: MONTH_FRESH_MS,
  });
  /* the writes the reads lack: those waiting to go, and those the server applied after the older of the two was asked */
  const pending = useShownWrites(viewer.data?.id, [itemsKey, occurrencesKey]);

  /* a repeat that is not in the reads yet has all its days once the library that counts them has come */
  const repeatDaysCome = useRepeatDaysCome();

  const snapshot = useMemo(() => {
    if (items.data === undefined || occurrences.data === undefined) return EMPTY_SNAPSHOT;
    const base: Snapshot = {
      items: items.data.items,
      occurrences: occurrences.data.items,
      series: [],
    };
    return applyPending(base, pending, { today: todayOf(), from, to });
  }, [items.data, occurrences.data, pending, from, to, repeatDaysCome]);

  const failed = items.isError || occurrences.isError;
  const status =
    items.data !== undefined && occurrences.data !== undefined
      ? "success"
      : failed
        ? "error"
        : "pending";
  return {
    snapshot,
    status,
    failure: firstFailure(readFailureOf(items), readFailureOf(occurrences)),
    placeholder: items.isPlaceholderData || occurrences.isPlaceholderData,
    refetch: () => {
      void items.refetch();
      void occurrences.refetch();
    },
  };
};
