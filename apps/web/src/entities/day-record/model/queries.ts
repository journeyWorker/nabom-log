/** What the screens ask of the record's lists (the contract's query grammar; `test/record.test.ts` parses each). */
import type { ListInput } from "~/shared/api/index.ts";
import { firstDayOf, lastDayOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";

/** One page is the most a collection gives (its `maxLimit`); a longer answer is read page by page. */
export const RECORD_PAGE = 200;

/** Every emotion of the person's list, hidden ones too, first to last. */
export const EMOTIONS_INPUT: ListInput = {
  sort: [{ field: "order", dir: "asc" }],
  limit: RECORD_PAGE,
};

/** The days of a month that hold something that is left; the same condition asks for the photos on those days. */
export const monthInput = (month: YearMonth): ListInput => ({
  where: { day: { $gte: firstDayOf(month), $lte: lastDayOf(month) } },
  sort: [{ field: "day", dir: "asc" }],
  limit: RECORD_PAGE,
});

/** The photos on one day. */
export const dayPhotosInput = (day: LocalDate): ListInput => ({
  where: { day: { $eq: day } },
  sort: [{ field: "day", dir: "asc" }],
  limit: RECORD_PAGE,
});
