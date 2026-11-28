import { compareDays } from "../calendar.ts";
import { expandRrule } from "./recurrence.ts";
import { type OverrideState, segmentAt, type SeriesState } from "./state.ts";

/**
 * An occurrence that was done or moved is kept by itself: it stays an occurrence after its repeat ended, and when a change
 * of the rule no longer makes its day. The days between that were never touched are not.
 */
export const isKept = (override: OverrideState | undefined): boolean =>
  override?.outcome === "done" || override?.movedTo !== undefined;

/**
 * Whether `date` is an occurrence of the repeat: the rule of its stretch makes it and the repeat was not ended before it,
 * or it was done or moved (what was recorded is kept).
 */
export const hasOccurrence = (
  series: SeriesState,
  date: string,
  override: OverrideState | undefined,
): boolean => {
  const segment = segmentAt(series, date);
  const made = expandRrule(segment.rrule, segment.from, date, date).length === 1;
  if (!made) return isKept(override);
  return series.until === undefined || compareDays(date, series.until) <= 0 || isKept(override);
};
