import { useInfiniteQuery } from "@tanstack/react-query";
import type { MomentCard } from "@nabom/domain";
import {
  call,
  insightsList,
  queryKeyOf,
  readFailureOf,
  type ReadFailure,
} from "~/shared/api/index.ts";
import { todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { momentsInput } from "./queries.ts";

export interface MomentMonth {
  readonly month: YearMonth;
  /** The cards of the month, the latest day first. */
  readonly cards: ReadonlyArray<MomentCard>;
}

export interface MomentsResult {
  /** The months read so far, the latest first: reading on goes to the month before the last. */
  readonly months: ReadonlyArray<MomentMonth>;
  readonly status: "pending" | "error" | "success";
  /** More months are on the server. */
  readonly hasMore: boolean;
  /** The next month is being read. */
  readonly loadingMore: boolean;
  /** Reading the next month failed; the months already read stay. */
  readonly moreFailed: boolean;
  /** The months on screen were read earlier and cannot be read again now, and why (`readFailureOf`). */
  readonly stale: ReadFailure | undefined;
  readonly loadMore: () => void;
  readonly refetch: () => void;
}

/** The days with a photo or a diary as cards, a month at a time, from `upTo` (the month on the head) on, the latest first. */
export const useMoments = (upTo: YearMonth): MomentsResult => {
  const input = momentsInput(todayOf(), upTo);
  const query = useInfiniteQuery({
    queryKey: queryKeyOf(insightsList, input),
    // the first page has no cursor; a read kept on the device brings that mark back as `null` (JSON has no `undefined`)
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      call(
        insightsList,
        { ...input, ...(pageParam === null ? {} : { cursor: pageParam }) },
        signal,
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
  const months = (query.data?.pages ?? []).flatMap((page) =>
    page.items.map((each): MomentMonth => ({ month: each.month, cards: each.moments ?? [] })),
  );
  const status = query.data !== undefined ? "success" : query.isError ? "error" : "pending";
  return {
    months,
    status,
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    moreFailed: query.isFetchNextPageError,
    stale: status === "success" ? readFailureOf(query) : undefined,
    /* a press while the next month is being read joins that read: it is not asked again */
    loadMore: () => void query.fetchNextPage({ cancelRefetch: false }),
    refetch: () => void query.refetch(),
  };
};
