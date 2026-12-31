import { useQuery } from "@tanstack/react-query";
import { Duration } from "effect";
import { useMemo } from "react";
import {
  callAll,
  holidaysList,
  queryKeyOf,
  type ListInput,
  type Page,
  type Holiday,
} from "~/shared/api/index.ts";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";

/** Every red day: the table is a few hundred rows (`maxLimit` 500), so one read is all of it for every month the calendar draws, not one read for each month. */
export const HOLIDAYS_INPUT: ListInput = {
  where: {},
  sort: [{ field: "on", dir: "asc" }],
  limit: 500,
};

/** They hardly ever change, and what a month needs of them is in the read already: it is read again after this long. */
const HOLIDAYS_FRESH = Duration.hours(6);

const NONE: ReadonlyMap<LocalDate, string> = new Map();

/**
 * The public holidays of a month by day, with the name of each (a day with two has the first). They are the same for
 * everyone and decide nothing: the calendar paints their numbers red and says `공휴일` to a reader. A table the server
 * could not get is an empty list, so while the read is made, and when it cannot be, the calendar paints Sundays only.
 */
export const useHolidays = (
  month: YearMonth,
  options: { readonly enabled?: boolean } = {},
): { readonly byDay: ReadonlyMap<LocalDate, string>; readonly pending: boolean } => {
  const read = useQuery({
    queryKey: queryKeyOf(holidaysList, HOLIDAYS_INPUT),
    queryFn: ({ signal }) => callAll(holidaysList, HOLIDAYS_INPUT, signal),
    placeholderData: (previous: Page<Holiday> | undefined) => previous,
    staleTime: Duration.toMillis(HOLIDAYS_FRESH),
    enabled: options.enabled ?? true,
    select: (page) => page.items,
  });
  const byDay = useMemo(() => {
    if (read.data === undefined || read.data.length === 0) return NONE;
    const result = new Map<LocalDate, string>();
    for (const holiday of read.data)
      if (holiday.on.startsWith(month) && !result.has(holiday.on))
        result.set(holiday.on, holiday.name);
    return result;
  }, [read.data, month]);
  return { byDay, pending: read.isPending };
};
