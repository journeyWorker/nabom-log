/** What the screens ask of `insights.list` (the contract's query grammar; `test/insight.test.ts` parses each). */
import type { ListInput } from "~/shared/api/index.ts";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";

/** The blocks a month of insights can carry besides the plan's numbers. */
export type Include = "routines" | "moods" | "photos" | "moments";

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
