/**
 * What the screens read off the routine rows. The rules are `@nabom/domain`'s (`isMarkableDay`, `isPlannedDay`,
 * `stickerOn`); this only arranges their answers for a day, a month and the rest list. A day a routine cannot be stuck
 * on has no line and no sentence.
 */
import {
  compareDays,
  isMarkableDay,
  isPlannedDay,
  stickerOn,
  type RestRow,
  type RoutineState,
  type StickerState,
} from "@nabom/domain";
import { monthOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import type { RoutineData } from "./use-routine-data.ts";

/** A routine's line on a day: its dotted place, or the sticker on it. */
export interface DayLine {
  readonly routine: RoutineState;
  readonly sticker: StickerState | undefined;
}

/** The routines of a day, in the person's order: those that can be stuck on it, and any routine that has a sticker on it. */
export const dayLines = (data: RoutineData, date: LocalDate): ReadonlyArray<DayLine> =>
  data.routines.flatMap((routine): ReadonlyArray<DayLine> => {
    const sticker = stickerOn(data.stickers, routine.id, date);
    return sticker !== undefined || isMarkableDay(routine, data.rests, date)
      ? [{ routine, sticker }]
      : [];
  });

/**
 * What the line folded over the axis counts of the routines (C-645): the routines that have an occurrence on the day are
 * the total and the done among them; a routine with no weekday is on no day's total, and a sticker on it (or on a day that
 * is none of its occurrences) is `extra`, said as `+1` beside the count.
 */
export const foldCounts = (
  data: RoutineData,
  date: LocalDate,
): { readonly done: number; readonly total: number; readonly extra: number } => {
  let done = 0;
  let total = 0;
  let extra = 0;
  for (const { routine, sticker } of dayLines(data, date)) {
    if (isPlannedDay(routine, data.rests, date)) {
      total += 1;
      if (sticker !== undefined) done += 1;
    } else if (sticker !== undefined) extra += 1;
  }
  return { done, total, extra };
};

/** A routine of the day's line: the dotted place, its sticker, or (on a day it rests) the mark of its rest. */
export interface StripLine extends DayLine {
  readonly resting: boolean;
  /**
   * The sticker is on a day that is no occurrence of a routine with weekdays: a "더 해냄" from before D68. It is
   * read as a day done, and taking it off asks first because it cannot be stuck again.
   */
  readonly offPlan: boolean;
}

/**
 * What the line over the axis draws: `dayLines` (a routine with no weekday is on every day), and with them the routines
 * that would have an occurrence if they were not resting, in the person's order, so a routine that was rested turns into
 * its rest and does not vanish.
 */
export const stripLines = (data: RoutineData, date: LocalDate): ReadonlyArray<StripLine> =>
  data.routines.flatMap((routine): ReadonlyArray<StripLine> => {
    const sticker = stickerOn(data.stickers, routine.id, date);
    const markable = isMarkableDay(routine, data.rests, date);
    if (sticker !== undefined || markable)
      return [{ routine, sticker, resting: false, offPlan: sticker !== undefined && !markable }];
    return isPlannedDay(routine, [], date)
      ? [{ routine, sticker: undefined, resting: true, offPlan: false }]
      : [];
  });

export const isAhead = (date: LocalDate, today: LocalDate): boolean => compareDays(date, today) > 0;

/** A sticker as a calendar cell draws it: the routine's color. Every routine sticker is the same dot (D68). */
export interface DaySticker {
  readonly id: string;
  readonly routineId: string;
  readonly color: RoutineState["color"];
}

/** The stickers of a month by day, each day's in the order of the routines. */
export const stickersByDay = (
  data: RoutineData,
  month: YearMonth,
): ReadonlyMap<LocalDate, ReadonlyArray<DaySticker>> => {
  const result = new Map<LocalDate, DaySticker[]>();
  for (const routine of data.routines) {
    for (const sticker of data.stickers) {
      if (sticker.routineId !== routine.id || monthOf(sticker.on) !== month) continue;
      const day = result.get(sticker.on) ?? [];
      day.push({ id: sticker.id, routineId: routine.id, color: routine.color });
      result.set(sticker.on, day);
    }
  }
  return result;
};

/** A rest period as the list shows it: one row of the contract for each routine in it. */
export interface RestGroup {
  readonly restId: string;
  readonly routines: ReadonlyArray<RoutineState>;
  readonly from: LocalDate;
  /** The last day off, when it has one. */
  readonly to: LocalDate | undefined;
  /** The day it asks again: only on a rest with no last day. */
  readonly reviewOn: LocalDate | undefined;
  readonly phase: "coming" | "going";
  /** A rest with no last day whose day to ask again has come. */
  readonly asking: boolean;
}

/** The rests that are not over: the ones whose day to look again has come first, then soonest first. */
export const restGroups = (data: RoutineData, today: LocalDate): ReadonlyArray<RestGroup> => {
  const open = data.rests.filter((row) => row.to === undefined || compareDays(row.to, today) >= 0);
  const byId = new Map<string, RestRow[]>();
  for (const row of open) byId.set(row.restId, [...(byId.get(row.restId) ?? []), row]);
  return [...byId.entries()]
    .map(([restId, rows]): RestGroup => {
      const first = rows.reduce((a, b) => (compareDays(a.from, b.from) <= 0 ? a : b));
      const ends = rows.map((row) => row.to);
      const to = ends.every((end) => end !== undefined)
        ? ends.reduce((a, b) => (compareDays(a ?? "", b ?? "") >= 0 ? a : b))
        : undefined;
      const reviews = rows.flatMap((row) => (row.reviewOn === undefined ? [] : [row.reviewOn]));
      const reviewOn =
        reviews.length === 0 ? undefined : reviews.reduce((a, b) => (a <= b ? a : b));
      return {
        restId,
        routines: data.routines.filter((routine) =>
          rows.some((row) => row.routineId === routine.id),
        ),
        from: first.from,
        to,
        reviewOn,
        phase: compareDays(first.from, today) > 0 ? "coming" : "going",
        asking: to === undefined && reviewOn !== undefined && compareDays(reviewOn, today) <= 0,
      };
    })
    .sort(
      (a, b) =>
        Number(b.asking) - Number(a.asking) ||
        compareDays(a.from, b.from) ||
        (a.restId < b.restId ? -1 : 1),
    );
};

/** The routines still in use: archived ones are gone from the list (archiving is not undone). */
export const listedRoutines = (data: RoutineData): ReadonlyArray<RoutineState> =>
  data.routines.filter((routine) => routine.archivedFrom === undefined);

/** The routines that can rest: still in use and with weekdays, since a routine with none has no days to rest (D68). */
export const restableRoutines = (data: RoutineData): ReadonlyArray<RoutineState> =>
  listedRoutines(data).filter((routine) => plannedDays(routine).length > 0);

/** The routines that were archived: only read, nothing brings one back. */
export const archivedRoutines = (data: RoutineData): ReadonlyArray<RoutineState> =>
  data.routines.filter((routine) => routine.archivedFrom !== undefined);

/** The first sticker that stops a rest of `routines` over `from` to `to` (no last day: for good), with its routine. */
export const restStickerConflict = (
  data: RoutineData,
  routines: ReadonlyArray<string>,
  from: LocalDate,
  to: LocalDate | undefined,
): { readonly routine: RoutineState; readonly on: LocalDate } | undefined => {
  const found = data.stickers
    .filter(
      (sticker) =>
        routines.includes(sticker.routineId) &&
        compareDays(sticker.on, from) >= 0 &&
        (to === undefined || compareDays(sticker.on, to) <= 0),
    )
    .sort((a, b) => compareDays(a.on, b.on))[0];
  const routine = data.routines.find((each) => each.id === found?.routineId);
  return found === undefined || routine === undefined ? undefined : { routine, on: found.on };
};

/** The weekdays a routine is planned on now: the last rule of its history. */
export const plannedDays = (routine: RoutineState): ReadonlyArray<number> =>
  routine.dayRules.at(-1)?.days ?? [];
