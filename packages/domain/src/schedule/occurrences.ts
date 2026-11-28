import { compareDays } from "../calendar.ts";
import { hasOccurrence, isKept } from "./occurrence-rules.ts";
import { expandRrule } from "./recurrence.ts";
import {
  faceOf,
  type OverrideState,
  overrideKey,
  type SeriesFace,
  type SeriesState,
  segmentsOf,
} from "./state.ts";

/** One occurrence of a repeat with what was recorded on it, as a day lists it. */
export interface OccurrenceView {
  readonly series: SeriesState;
  readonly originalDate: string;
  readonly override: OverrideState | undefined;
  /** What it is: its stretch of the repeat, and what was changed on this occurrence alone. */
  readonly face: SeriesFace;
}

/**
 * The days the rules of `series` make between `from` and `to`, stretch by stretch: a stretch makes days from its own
 * first day to the day before the next stretch begins.
 */
const madeBetween = (series: SeriesState, from: string, to: string): ReadonlyArray<string> =>
  segmentsOf(series).flatMap((segment) => {
    const first = compareDays(from, segment.from) < 0 ? segment.from : from;
    const last =
      segment.through === undefined || compareDays(to, segment.through) < 0 ? to : segment.through;
    return compareDays(first, last) > 0
      ? []
      : expandRrule(segment.rrule, segment.from, first, last);
  });

/**
 * The occurrences the rules of `series` make between `from` and `to`, with their overrides; the ones taken out for that
 * day only are not there. A day that was done or moved stays an occurrence when a change of the rule no longer makes it:
 * what was recorded is kept. Sorted by day, then by the series' id.
 */
export const occurrencesBetween = (
  series: ReadonlyArray<SeriesState>,
  overrides: ReadonlyArray<OverrideState>,
  from: string,
  to: string,
): ReadonlyArray<OccurrenceView> => {
  const byKey = new Map(
    overrides.map((override) => [overrideKey(override.seriesId, override.originalDate), override]),
  );
  return series
    .flatMap((each) => {
      const kept = overrides
        .filter(
          (override) =>
            override.seriesId === each.id &&
            isKept(override) &&
            compareDays(override.originalDate, from) >= 0 &&
            compareDays(override.originalDate, to) <= 0,
        )
        .map((override) => override.originalDate);
      return [...new Set([...madeBetween(each, from, to), ...kept])].map((originalDate) => {
        const override = byKey.get(overrideKey(each.id, originalDate));
        return { series: each, originalDate, override, face: faceOf(each, originalDate, override) };
      });
    })
    .filter((view) => hasOccurrence(view.series, view.originalDate, view.override))
    .filter((view) => view.override?.excluded !== true)
    .toSorted(
      (a, b) => compareDays(a.originalDate, b.originalDate) || (a.series.id < b.series.id ? -1 : 1),
    );
};
