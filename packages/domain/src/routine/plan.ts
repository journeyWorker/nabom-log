import { compareDays, nextDay, weekdayOf } from "../calendar.ts";
import type { RestRow, RoutineState, StickerState } from "./state.ts";

/** The weekdays a routine is planned on at `day`: those of the last rule that has begun, none before it was made. */
export const daysOn = (routine: RoutineState, day: string): ReadonlyArray<number> => {
  const begun = routine.dayRules.filter((rule) => compareDays(rule.from, day) <= 0);
  return begun.at(-1)?.days ?? [];
};

export const isRestDay = (rests: ReadonlyArray<RestRow>, routineId: string, day: string): boolean =>
  rests.some(
    (rest) =>
      rest.routineId === routineId &&
      compareDays(rest.from, day) <= 0 &&
      (rest.to === undefined || compareDays(day, rest.to) <= 0),
  );

/** Whether the routine is archived at `day`: archiving is from a day on, and the days before it stay. */
export const isArchivedOn = (routine: RoutineState, day: string): boolean =>
  routine.archivedFrom !== undefined && compareDays(routine.archivedFrom, day) <= 0;

/**
 * Whether the routine has no weekday at `day` (D68, "요일 없이"): the rule in force that day is an empty one, and a day
 * before the first rule is read by the first rule, so a routine made with no weekday can be marked on days before it was
 * made. An archived routine has no such day from its archiving on.
 */
export const isAnydayOn = (routine: RoutineState, day: string): boolean => {
  const begun = routine.dayRules.filter((rule) => compareDays(rule.from, day) <= 0);
  const rule = begun.at(-1) ?? routine.dayRules[0];
  return rule !== undefined && rule.days.length === 0 && !isArchivedOn(routine, day);
};

/**
 * Whether `day` is an occurrence of the routine: it was made by then, it is not archived yet, its weekday is planned on
 * that day, and it is not a day off. A day that is not an occurrence is not a miss: it is in no denominator.
 */
export const isPlannedDay = (
  routine: RoutineState,
  rests: ReadonlyArray<RestRow>,
  day: string,
): boolean =>
  compareDays(day, routine.createdOn) >= 0 &&
  !isArchivedOn(routine, day) &&
  daysOn(routine, day).includes(weekdayOf(day)) &&
  !isRestDay(rests, routine.id, day);

/** Whether a sticker can be stuck on `day`: an occurrence of the routine, or a day of a routine with no weekday. */
export const isMarkableDay = (
  routine: RoutineState,
  rests: ReadonlyArray<RestRow>,
  day: string,
): boolean => isPlannedDay(routine, rests, day) || isAnydayOn(routine, day);

/**
 * The day a change to a routine (its weekdays, archiving, the end of a rest) takes effect: today, or tomorrow when a
 * sticker is already on today, so that today's occurrences never fall below today's stickers.
 */
export const effectiveDay = (today: string, stickerToday: boolean): string =>
  stickerToday ? nextDay(today) : today;

export const stickerOn = (
  stickers: Iterable<StickerState>,
  routineId: string,
  day: string,
): StickerState | undefined => {
  for (const sticker of stickers)
    if (sticker.routineId === routineId && sticker.on === day) return sticker;
  return undefined;
};
