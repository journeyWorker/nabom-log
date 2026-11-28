import { compareDays, nextDay } from "../calendar.ts";
import { isArchivedOn, isPlannedDay, stickerOn } from "./plan.ts";
import type { RestRow, RoutineState, StickerState } from "./state.ts";

/** The days from `from` to `to`, both included. */
const daysBetween = (from: string, to: string): ReadonlyArray<string> => {
  const days: Array<string> = [];
  for (let day = from; compareDays(day, to) <= 0; day = nextDay(day)) days.push(day);
  return days;
};

/**
 * Routine achievement up to `asOf` (brief routine-check F5): the occurrences up to that day that have a sticker, over the
 * occurrences up to that day. A day off and a weekday that is not planned are not occurrences, so they are in neither
 * count. There is no streak: nothing here looks at consecutive days.
 */
export const routineAchievement = (
  routines: ReadonlyArray<RoutineState>,
  rests: ReadonlyArray<RestRow>,
  stickers: ReadonlyArray<StickerState>,
  period: { readonly from: string; readonly to: string },
  asOf: string,
): { readonly occurrences: number; readonly stuck: number } => {
  const last = compareDays(period.to, asOf) < 0 ? period.to : asOf;
  let occurrences = 0;
  let stuck = 0;
  for (const routine of routines) {
    const first = compareDays(period.from, routine.createdOn) < 0 ? routine.createdOn : period.from;
    if (compareDays(first, last) > 0) continue;
    for (const day of daysBetween(first, last)) {
      if (!isPlannedDay(routine, rests, day)) continue;
      occurrences += 1;
      if (stickerOn(stickers, routine.id, day)?.kind === "planned") stuck += 1;
    }
  }
  return { occurrences, stuck };
};

/**
 * The routines the "more" button lists on a day (brief extra-sticker F2): active that day, no occurrence on it, no sticker
 * on it yet. A day that is ahead of today has none: only what is done is stuck.
 */
export const moreCandidates = (
  routines: ReadonlyArray<RoutineState>,
  rests: ReadonlyArray<RestRow>,
  stickers: ReadonlyArray<StickerState>,
  day: string,
  today: string,
): ReadonlyArray<RoutineState> =>
  compareDays(day, today) > 0
    ? []
    : routines
        .filter(
          (routine) =>
            compareDays(day, routine.createdOn) >= 0 &&
            !isArchivedOn(routine, day) &&
            !isPlannedDay(routine, rests, day) &&
            stickerOn(stickers, routine.id, day) === undefined,
        )
        .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
