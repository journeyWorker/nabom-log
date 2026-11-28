import { compareDays, monthOfDay } from "../calendar.ts";
import { lastDayOf, type OverrideState, type PlanItemState } from "./state.ts";

/** One occurrence of a repeat as the numbers see it: the day the rule made it and what was recorded on it. */
export interface OccurrenceFact {
  readonly originalDate: string;
  readonly override?: OverrideState | undefined;
}

export interface Period {
  readonly from: string;
  readonly to: string;
}

const within = (day: string, period: Period, asOf: string): boolean =>
  compareDays(day, period.from) >= 0 &&
  compareDays(day, period.to) <= 0 &&
  compareDays(day, asOf) <= 0;

/** The outcome of one counted plan: it was done, or it is open. */
type Counted = "done" | "open";

const earlyDone = (
  planned: string,
  doneOn: string | undefined,
  outcome: string | undefined,
): boolean => outcome === "done" && doneOn !== undefined && compareDays(doneOn, planned) < 0;

/**
 * `P(period, asOf)` and the rate (architecture 4.4, ADR 0005): the dated plans of the period whose day has come, less
 * those moved on (they are counted where they ended), the occurrences taken out, and those done before their day (they
 * are a bonus, not part of the plan). A plan over several days is one plan, on its last day. Someday plans are in no period. The rate is done over done and open.
 */
export const completion = (
  items: ReadonlyArray<PlanItemState>,
  occurrences: ReadonlyArray<OccurrenceFact>,
  period: Period,
  asOf: string,
): { readonly planned: number; readonly done: number; readonly open: number } => {
  const counted: Array<Counted> = [];
  for (const item of items) {
    const planned = lastDayOf(item);
    if (planned === undefined || item.movedTo !== undefined) continue;
    if (!within(planned, period, asOf)) continue;
    if (item.bonus === true || earlyDone(planned, item.doneOn, item.outcome)) continue;
    counted.push(item.outcome);
  }
  for (const occurrence of occurrences) {
    const { override } = occurrence;
    if (override?.excluded === true || override?.movedTo !== undefined) continue;
    if (!within(occurrence.originalDate, period, asOf)) continue;
    if (earlyDone(occurrence.originalDate, override?.doneOn, override?.outcome)) continue;
    counted.push(override?.outcome ?? "open");
  }
  const done = counted.filter((outcome) => outcome === "done").length;
  return { planned: counted.length, done, open: counted.length - done };
};

/**
 * "Taken up again" in a month: the chains that were postponed at least once (some item of the chain came from a day) whose
 * end is done, and done in that month. A chain on the someday list is counted nowhere.
 */
export const recovered = (items: ReadonlyArray<PlanItemState>, month: string): number => {
  const chains = new Map<string, Array<PlanItemState>>();
  for (const item of items)
    chains.set(item.chainRoot, [...(chains.get(item.chainRoot) ?? []), item]);
  let count = 0;
  for (const chain of chains.values()) {
    // postponed: some item came from a day; or it came from the someday list that a day's plan was put on (the chain began on a day)
    const postponed = chain.some(
      (item) =>
        item.movedFrom?.on !== undefined ||
        (item.movedFrom !== undefined && item.chainRootOn !== undefined),
    );
    const end = chain.find((item) => item.movedTo === undefined);
    if (
      postponed &&
      end?.outcome === "done" &&
      end.doneOn !== undefined &&
      monthOfDay(end.doneOn) === month
    )
      count += 1;
  }
  return count;
};
