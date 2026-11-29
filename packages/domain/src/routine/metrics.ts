import { compareDays, nextDay } from "../calendar.ts";
import { isPlannedDay, stickerOn } from "./plan.ts";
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
 * count. A sticker on a day that is not an occurrence (a routine with no weekday, D68, or a "more" one from before it)
 * is not in either count. There is no streak: nothing here looks at consecutive days.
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
      if (stickerOn(stickers, routine.id, day) !== undefined) stuck += 1;
    }
  }
  return { occurrences, stuck };
};

/** The days of `period` up to `asOf` the routine has a sticker on: the days it was done (D68), whatever the weekdays. */
export const doneDays = (
  stickers: ReadonlyArray<StickerState>,
  routineId: string,
  period: { readonly from: string; readonly to: string },
  asOf: string,
): number => {
  const last = compareDays(period.to, asOf) < 0 ? period.to : asOf;
  return stickers.filter(
    (sticker) =>
      sticker.routineId === routineId &&
      compareDays(sticker.on, period.from) >= 0 &&
      compareDays(sticker.on, last) <= 0,
  ).length;
};
