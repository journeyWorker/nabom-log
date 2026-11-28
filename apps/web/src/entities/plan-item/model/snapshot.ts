import type { Occurrence, PlanItem, PlanSeries } from "~/shared/api/index.ts";

/** What the server said about a stretch of time: the items, the occurrences the rules make, and the rules. */
export interface Snapshot {
  readonly items: ReadonlyArray<PlanItem>;
  readonly occurrences: ReadonlyArray<Occurrence>;
  readonly series: ReadonlyArray<PlanSeries>;
}

export const EMPTY_SNAPSHOT: Snapshot = { items: [], occurrences: [], series: [] };
