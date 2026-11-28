import { useMemo } from "react";
import { datedEntries, usePlanSnapshot, type Entry } from "~/entities/plan-item/index.ts";
import { firstDayOf, lastDayOf, monthOf, type YearMonth } from "~/shared/lib/dates.ts";

/** The 다시 챙긴 일 of a month: plans postponed once or more whose last plan was done in it, the latest done first. */
export const useRecovered = (month: YearMonth): ReadonlyArray<Entry> => {
  const { snapshot } = usePlanSnapshot(firstDayOf(month), lastDayOf(month));
  return useMemo(
    () =>
      datedEntries(snapshot)
        .filter(
          (entry) =>
            entry.state === "done" &&
            entry.recovered &&
            entry.doneOn !== undefined &&
            monthOf(entry.doneOn) === month,
        )
        .toSorted((a, b) => (b.doneOn ?? "").localeCompare(a.doneOn ?? "")),
    [snapshot, month],
  );
};
