import { occurrencesBetween } from "./schedule/occurrences.ts";
import type { OverrideState, PlanItemState, SeriesState } from "./schedule/state.ts";
import type { OutdoorPlan } from "./weather/rain.ts";

/** The day and time a plan is at: a new day or a new time is a new notice. */
export const atOf = (plan: Pick<OutdoorPlan, "on" | "start" | "end">): string =>
  `${plan.on}|${plan.start ?? ""}|${plan.end ?? ""}`;

/**
 * The plans that are marked outdoors and still to be done between two days: a plan item that is open and not moved on, and
 * each day of a repeat that the rules make, not taken out, not done and not moved. Each is judged for the place it names or
 * else the place the person lives in; with neither there is no weather to read, and it is left out.
 */
export const outdoorPlansOf = (input: {
  readonly items: ReadonlyArray<PlanItemState>;
  readonly series: ReadonlyArray<SeriesState>;
  readonly overrides: ReadonlyArray<OverrideState>;
  readonly from: string;
  readonly to: string;
  readonly home: string | undefined;
  /** The hour the person's day begins at: a timed plan before it is the next morning's. */
  readonly dayStart?: number | undefined;
}): ReadonlyArray<OutdoorPlan> => {
  const plans: Array<OutdoorPlan> = [];
  for (const item of input.items) {
    if (item.outdoor !== true || item.outcome !== "open" || item.movedTo !== undefined) continue;
    if (item.placement.kind !== "date") continue;
    const region = item.place?.region ?? input.home;
    if (region === undefined) continue;
    plans.push({
      ref: { kind: "item", id: item.id },
      key: item.id,
      title: item.title,
      on: item.placement.on,
      ...(item.when?.kind === "span" ? { through: item.when.to } : {}),
      ...(item.when?.kind === "timed"
        ? { start: item.when.start, ...(item.when.end === undefined ? {} : { end: item.when.end }) }
        : {}),
      region,
      ...(input.dayStart === undefined ? {} : { dayStart: input.dayStart }),
    });
  }
  for (const view of occurrencesBetween(input.series, input.overrides, input.from, input.to)) {
    const { face, override } = view;
    if (face.outdoor !== true || override?.outcome === "done" || override?.movedTo !== undefined)
      continue;
    const region = face.place?.region ?? input.home;
    if (region === undefined) continue;
    plans.push({
      ref: { kind: "occurrence", seriesId: view.series.id, date: view.originalDate },
      key: `${view.series.id}~${view.originalDate}`,
      title: face.title,
      on: view.originalDate,
      ...(face.when === undefined
        ? {}
        : {
            start: face.when.start,
            ...(face.when.end === undefined ? {} : { end: face.when.end }),
          }),
      region,
      ...(input.dayStart === undefined ? {} : { dayStart: input.dayStart }),
    });
  }
  return plans;
};
