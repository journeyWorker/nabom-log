import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { MomentCard } from "@nabom/domain";
import { readFailureOf, type ReadFailure } from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { useReadOutdated } from "~/shared/outbox/index.ts";
import { momentsQuery } from "./queries.ts";
import { cardsWith, unseenWrites } from "./reread-album.ts";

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
  /** The server has applied a write of photos, days or emotions the months read do not have. */
  readonly outdated: boolean;
  /** The months as they may be drawn now: with the new words and faces laid over them, or none while they have to be read. */
  readonly current: ReadonlyArray<MomentMonth> | undefined;
  /** A read is on its way. */
  readonly fetching: boolean;
  /** The latest read failed and none is on its way. */
  readonly failed: boolean;
  readonly loadMore: () => void;
  readonly refetch: () => void;
}

/** The days with a photo or a diary as cards, a month at a time, from `upTo` (the month on the head) on, the latest first. */
export const useMoments = (upTo: YearMonth): MomentsResult => {
  const options = momentsQuery(todayOf(), upTo);
  const query = useInfiniteQuery(options);
  const client = useQueryClient();
  const outdated = useReadOutdated(options.queryKey);
  const months = (query.data?.pages ?? []).flatMap((page) =>
    page.items.map((each): MomentMonth => ({ month: each.month, cards: each.moments ?? [] })),
  );
  const owner = useViewer().data?.id;
  /* another person's writes, kept a moment longer than their reads, are never laid over these */
  const writes = outdated
    ? unseenWrites(client, options.queryKey)?.filter((row) => row.owner === owner)
    : undefined;
  const status = query.data !== undefined ? "success" : query.isError ? "error" : "pending";
  return {
    months,
    status,
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    moreFailed: query.isFetchNextPageError,
    stale: status === "success" ? readFailureOf(query) : undefined,
    outdated,
    current: !outdated
      ? months
      : writes === undefined
        ? undefined
        : cardsWith(months, writes, upTo, query.hasNextPage),
    fetching: query.isFetching,
    failed: query.isError && !query.isFetching,
    /* a press while the next month is being read joins that read: it is not asked again */
    loadMore: () => void query.fetchNextPage({ cancelRefetch: false }),
    refetch: () => void query.refetch(),
  };
};
