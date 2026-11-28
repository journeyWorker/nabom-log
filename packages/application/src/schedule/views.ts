import type { Occurrence, PlanItem, PlanSeries } from "@nabom/contract";
import {
  isBonus,
  type OccurrenceView,
  overrideKey,
  type OverrideState,
  type PlanItemState,
  type SeriesState,
} from "@nabom/domain";

/** The item as the calendar reads it: its trace, its source, and `early` when it was done before its day. */
export const itemView = (state: PlanItemState): PlanItem => ({
  id: state.id,
  title: state.title,
  category: state.category,
  placement: state.placement,
  ...(state.when === undefined ? {} : { when: state.when }),
  ...(state.memo === undefined ? {} : { memo: state.memo }),
  ...(state.place === undefined ? {} : { place: state.place }),
  ...(state.outdoor === undefined ? {} : { outdoor: state.outdoor }),
  outcome: state.outcome,
  ...(state.doneOn === undefined ? {} : { doneOn: state.doneOn }),
  ...(state.actual === undefined ? {} : { actual: state.actual }),
  ...(isBonus(state) ? { early: true } : {}),
  ...(state.movedTo === undefined ? {} : { movedTo: state.movedTo }),
  ...(state.movedFrom === undefined ? {} : { movedFrom: state.movedFrom }),
  ...(state.chainRootOn === undefined ? {} : { chainRootOn: state.chainRootOn }),
  ...(state.chainRoot === state.id ? {} : { chainRoot: state.chainRoot }),
  ...(state.parent === undefined ? {} : { parent: state.parent }),
});

export const seriesView = (state: SeriesState): PlanSeries => ({
  id: state.id,
  title: state.title,
  category: state.category,
  rrule: state.rrule,
  start: state.start,
  ...(state.until === undefined ? {} : { until: state.until }),
  ...(state.when === undefined ? {} : { when: state.when }),
  ...(state.memo === undefined ? {} : { memo: state.memo }),
  ...(state.place === undefined ? {} : { place: state.place }),
  ...(state.outdoor === undefined ? {} : { outdoor: state.outdoor }),
  ...(state.later === undefined || state.later.length === 0 ? {} : { later: state.later }),
});

export const occurrenceView = (view: OccurrenceView): Occurrence => {
  const { series, originalDate, override, face } = view;
  const doneOn = override?.outcome === "done" ? override.doneOn : undefined;
  return {
    seriesId: series.id,
    originalDate,
    title: face.title,
    category: face.category,
    rrule: face.rrule,
    ...(face.when === undefined ? {} : { when: face.when }),
    ...(face.memo === undefined ? {} : { memo: face.memo }),
    ...(face.place === undefined ? {} : { place: face.place }),
    ...(face.outdoor === undefined ? {} : { outdoor: face.outdoor }),
    outcome: override?.outcome ?? "open",
    ...(doneOn === undefined ? {} : { doneOn }),
    ...(override?.outcome === "done" && override.actual !== undefined
      ? { actual: override.actual }
      : {}),
    ...(doneOn !== undefined && doneOn < originalDate ? { early: true } : {}),
    ...(override?.movedTo === undefined ? {} : { movedTo: override.movedTo }),
  };
};

export const overrideOf = (
  overrides: ReadonlyArray<OverrideState>,
  seriesId: string,
  date: string,
): OverrideState | undefined =>
  overrides.find(
    (each) => overrideKey(each.seriesId, each.originalDate) === overrideKey(seriesId, date),
  );
