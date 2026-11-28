/** What the screens ask of `plan-items.list` (the contract's query grammar; `test/operations.test.ts` parses each). */
import type { ListInput } from "~/shared/api/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** One page of plan items is the most the collection gives (its `maxLimit`); a longer answer is read page by page. */
export const ITEMS_PAGE = 200;

/**
 * The plans of a stretch of days: the ones that are on them (a plan over several days is on each day from its first to
 * its last: `on <= to and endOn >= from`, where `endOn` is the last day and the first for a plan on one day), and the
 * ones done on them (an early done sits elsewhere).
 */
export const stretchInput = (from: LocalDate, to: LocalDate): ListInput => ({
  where: {
    $or: [{ on: { $lte: to }, endOn: { $gte: from } }, { doneOn: { $gte: from, $lte: to } }],
  },
  sort: [{ field: "on", dir: "asc" }],
  limit: ITEMS_PAGE,
});

/**
 * The plans waiting in 언젠가, the longest waiting first: the ones that were not moved on and hang on no plan, with no
 * sort, so the order is the ids' (UUIDv7, the order they were written). They have no day, so no stretch of dates reads
 * them. A to-do that hangs on a plan is in that plan's group (`children.ts`).
 */
export const WAITING_INPUT: ListInput = {
  where: { placement: "someday", moved: false, parent: { $exists: false } },
  limit: ITEMS_PAGE,
};
