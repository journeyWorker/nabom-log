import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  callAll,
  holidaysList,
  queryKeyOf,
  type ListInput,
  type Page,
  type Holiday,
} from "~/shared/api/index.ts";
import { firstDayOf, lastDayOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";

/** The red days of a month. A month holds a few at most; one page of the collection is the whole table (`maxLimit` 500). */
export const holidaysInput = (month: YearMonth): ListInput => ({
  where: { on: { $gte: firstDayOf(month), $lte: lastDayOf(month) } },
  sort: [{ field: "on", dir: "asc" }],
  limit: 100,
});

const NONE: ReadonlyMap<LocalDate, string> = new Map();

/**
 * The public holidays of a month by day, with the name of each (a day with two has the first). They are the same for
 * everyone and decide nothing: the calendar paints their numbers red and says `공휴일` to a reader. A table the server
 * could not get is an empty list, so while the read is made, and when it cannot be, the calendar paints Sundays only.
 */
export const useHolidays = (
  month: YearMonth,
): { readonly byDay: ReadonlyMap<LocalDate, string>; readonly pending: boolean } => {
  const input = holidaysInput(month);
  const read = useQuery({
    queryKey: queryKeyOf(holidaysList, input),
    queryFn: ({ signal }) => callAll(holidaysList, input, signal),
    placeholderData: (previous: Page<Holiday> | undefined) => previous,
    select: (page) => page.items,
  });
  const byDay = useMemo(() => {
    if (read.data === undefined || read.data.length === 0) return NONE;
    const result = new Map<LocalDate, string>();
    for (const holiday of read.data)
      if (!result.has(holiday.on)) result.set(holiday.on, holiday.name);
    return result;
  }, [read.data]);
  return { byDay, pending: read.isPending };
};
