import {
  lastDayOf as planLastDay,
  monthOfDay,
  planNumbers,
  type OccurrenceFact,
  type OverrideState,
  type PlanItemState,
  type PlanNumbers,
  type StickerState,
} from "@nabom/domain";
import { useMemo } from "react";
import { datedEntries, usePlanSnapshot, type Snapshot } from "~/entities/plan-item/index.ts";
import { useMonthStickers } from "~/entities/routine/index.ts";
import type { Category } from "~/shared/api/index.ts";
import {
  firstDayOf,
  lastDayOf,
  shiftMonth,
  todayOf,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";

const inMonth = (day: LocalDate | undefined, month: YearMonth): boolean =>
  day !== undefined && monthOfDay(day) === month;

/**
 * The facts of a month the plan's numbers are made from, taken from what the screen shows (the server's answer with
 * the writes still waiting on the device applied) the way the server takes them from its tables: the plans placed or
 * done in the month that were not moved on (one item for each chain, its end), and the occurrences of the repeats.
 */
const sourcesOf = (snapshot: Snapshot, month: YearMonth) => {
  const items = snapshot.items.flatMap((item): ReadonlyArray<PlanItemState> =>
    item.placement.kind === "date" &&
    item.movedTo === undefined &&
    // a plan over several days counts in the month of its last day
    (inMonth(planLastDay(item), month) || (item.outcome === "done" && inMonth(item.doneOn, month)))
      ? [
          {
            id: item.id,
            title: item.title,
            category: item.category,
            placement: item.placement,
            ...(item.when === undefined ? {} : { when: item.when }),
            outcome: item.outcome,
            ...(item.doneOn === undefined ? {} : { doneOn: item.doneOn }),
            ...(item.movedFrom === undefined ? {} : { movedFrom: item.movedFrom }),
            chainRoot: item.id,
            ...(item.chainRootOn === undefined ? {} : { chainRootOn: item.chainRootOn }),
          },
        ]
      : [],
  );
  const overrides = snapshot.occurrences.flatMap((occurrence): ReadonlyArray<OverrideState> =>
    occurrence.outcome === "done" || occurrence.movedTo !== undefined
      ? [
          {
            seriesId: occurrence.seriesId,
            originalDate: occurrence.originalDate,
            outcome: occurrence.outcome,
            ...(occurrence.doneOn === undefined ? {} : { doneOn: occurrence.doneOn }),
            ...(occurrence.movedTo === undefined ? {} : { movedTo: occurrence.movedTo }),
          },
        ]
      : [],
  );
  const overrideOf = new Map(
    overrides.map((override) => [`${override.seriesId}/${override.originalDate}`, override]),
  );
  const occurrences = snapshot.occurrences.map((occurrence): OccurrenceFact => ({
    originalDate: occurrence.originalDate,
    override: overrideOf.get(`${occurrence.seriesId}/${occurrence.originalDate}`),
  }));
  return { items, occurrences, overrides };
};

/**
 * The days a month's numbers are read over: the month, and the month after it. A repeat's occurrence done early counts
 * in the month it was done in, though its day is later (the server counts every occurrence done in the month, whatever
 * day the rule made it), so the occurrences the device holds must reach past the month's end.
 */
export const numbersRangeOf = (
  month: YearMonth,
): { readonly from: LocalDate; readonly to: LocalDate } => ({
  from: firstDayOf(month),
  to: lastDayOf(shiftMonth(month, 1)),
});

/** The month's numbers from the plans on screen and the month's stickers: `planNumbers`, the server's own function. */
export const monthNumbersOf = (
  snapshot: Snapshot,
  stickers: ReadonlyArray<StickerState>,
  month: YearMonth,
  asOf: LocalDate,
): PlanNumbers => planNumbers({ month, asOf, ...sourcesOf(snapshot, month), stickers });

export interface MonthNumbers {
  /** Counted by the server's own function (`planNumbers`) on the plans and stickers the screen shows. */
  readonly numbers: PlanNumbers | undefined;
  /** The plans done in the month, one sticker each: the pile of the month's page. */
  readonly doneStickers: ReadonlyArray<{ readonly key: string; readonly category: Category }>;
  readonly status: "pending" | "error" | "success";
  readonly refetch: () => void;
}

/**
 * The month's numbers under the calendar, counted on this device from the plans of the month and its stickers, as of
 * today, by `planNumbers` of `@nabom/domain` (no rule is written here). Until both are read it says nothing: a number
 * made of half the facts would be wrong.
 */
export const useMonthNumbers = (month: YearMonth): MonthNumbers => {
  const { from, to } = numbersRangeOf(month);
  const plan = usePlanSnapshot(from, to);
  const routine = useMonthStickers(month);
  const asOf = todayOf();
  const ready = plan.status === "success" && routine.status === "success";
  const stickers: ReadonlyArray<StickerState> = routine.stickers;
  const numbers = useMemo(
    () => (ready ? monthNumbersOf(plan.snapshot, stickers, month, asOf) : undefined),
    [ready, plan.snapshot, stickers, month, asOf],
  );
  const entries = useMemo(() => datedEntries(plan.snapshot), [plan.snapshot]);
  const doneStickers = useMemo(
    () =>
      entries
        .filter((entry) => entry.state === "done" && inMonth(entry.doneOn, month))
        .map((entry) => ({ key: entry.key, category: entry.category })),
    [entries, month],
  );
  return {
    numbers,
    doneStickers,
    status:
      plan.status === "error" || routine.status === "error"
        ? "error"
        : ready
          ? "success"
          : "pending",
    refetch: () => {
      plan.refetch();
      routine.refetch();
    },
  };
};
