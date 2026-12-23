/** What the screens ask of `insights.list` (the contract's query grammar; `test/insight.test.ts` parses each). */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { call, insightsList, queryKeyOf, type ListInput } from "~/shared/api/index.ts";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";

/** The blocks a month of insights can carry besides the plan's numbers. */
export type Include = "routines" | "moods" | "photos" | "moments";

/** The blocks that say whether a month with no plan has a page. */
export const PAGE_BLOCKS: ReadonlyArray<Include> = ["moods", "photos", "moments"];

/** One month, as of a day (today): the plan's numbers and the blocks asked for. */
export const monthInput = (
  month: YearMonth,
  asOf: LocalDate,
  include: ReadonlyArray<Include>,
): ListInput => ({ where: { month, asOf }, include, limit: 1 });

/**
 * The months that have a photo or a diary, the latest first, with the cards of each: a page is one month, and the
 * cursor goes on to the month before. With `upTo` the months after it are left out, so the first page is the month
 * itself or the latest before it.
 */
export const momentsInput = (asOf: LocalDate, upTo?: YearMonth): ListInput => ({
  where: { hasMoments: true, asOf, ...(upTo === undefined ? {} : { month: { $lte: upTo } }) },
  sort: [{ field: "month", dir: "desc" }],
  include: ["moments"],
  limit: 1,
});

/* a screen and the read made behind it (`reread-album.ts`) ask the same way: a read brought back from the device has no
   way of its own to be asked */

export const monthQuery = (month: YearMonth, asOf: LocalDate, include: ReadonlyArray<Include>) => {
  const input = monthInput(month, asOf, include);
  return queryOptions({
    queryKey: queryKeyOf(insightsList, input),
    queryFn: ({ signal }) => call(insightsList, input, signal),
  });
};

export const momentsQuery = (asOf: LocalDate, upTo: YearMonth) => {
  const input = momentsInput(asOf, upTo);
  return infiniteQueryOptions({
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
};
