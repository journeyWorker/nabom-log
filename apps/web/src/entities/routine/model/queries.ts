/** What the screens ask of the routine reads (the contract's query grammar; `test/routine.test.ts` parses each). */
import type { ListInput } from "~/shared/api/index.ts";
import { firstDayOf, lastDayOf, type YearMonth } from "~/shared/lib/dates.ts";

/** One page is the most a collection gives (its `maxLimit`); a longer answer is read page by page. */
export const ROUTINE_PAGE = 200;

/** Every routine, archived ones too (their past stickers keep their names), in the person's order. */
export const ROUTINES_INPUT: ListInput = {
  sort: [{ field: "order", dir: "asc" }],
  limit: ROUTINE_PAGE,
};

/** Every rest period: a routine's occurrences depend on all of them, not on the month on screen. */
export const RESTS_INPUT: ListInput = {
  sort: [{ field: "from", dir: "asc" }],
  limit: ROUTINE_PAGE,
};

/** The stickers stuck on the days of a month. */
export const stickersInput = (month: YearMonth): ListInput => ({
  where: { on: { $gte: firstDayOf(month), $lte: lastDayOf(month) } },
  sort: [{ field: "on", dir: "asc" }],
  limit: ROUTINE_PAGE,
});
