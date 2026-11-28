import type { NavigateOptions } from "@tanstack/react-router";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** The day's own screen in the day tab: where a page of that day goes back to when it was opened by its address. */
export const dayAddress = (date: LocalDate): NavigateOptions => ({
  to: "/day/$date",
  params: { date },
});

/**
 * What names a row in the address `/day/$date/items/$id`: an item's own id, or the series of an occurrence (the date
 * of the address is the occurrence's, so `<seriesId>/<date>` is not carried in one segment).
 */
export const entryIdOf = (entry: Entry): string =>
  entry.ref.kind === "item" ? entry.ref.id : entry.ref.seriesId;

/** The row an address names, among the rows of its day. */
export const entryAt = (
  entries: ReadonlyArray<Entry>,
  date: LocalDate,
  id: string,
): Entry | undefined => entries.find((entry) => entry.on === date && entryIdOf(entry) === id);
