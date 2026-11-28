/**
 * What the screens read off the routine rows. The rules are `@nabom/domain`'s (`isPlannedDay`, `moreCandidates`,
 * `stickerOn`); this only arranges their answers for a day, a month and the rest list. A day that is not an occurrence
 * has no line and no sentence.
 */
import {
  compareDays,
  isPlannedDay,
  moreCandidates,
  stickerOn,
  type RestRow,
  type RoutineState,
  type StickerState,
} from "@nabom/domain";
import { monthOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import type { RoutineData } from "./use-routine-data.ts";

/** A routine's line on a day: its dotted place, or the sticker on it (an acorn when the day was not planned). */
export interface DayLine {
  readonly routine: RoutineState;
  readonly sticker: StickerState | undefined;
}

/** The routines of a day, in the person's order: the occurrences, and any routine that has a sticker on it. */
export const dayLines = (data: RoutineData, date: LocalDate): ReadonlyArray<DayLine> =>
  data.routines.flatMap((routine): ReadonlyArray<DayLine> => {
    const sticker = stickerOn(data.stickers, routine.id, date);
    return sticker !== undefined || isPlannedDay(routine, data.rests, date)
      ? [{ routine, sticker }]
      : [];
  });

/** A routine of the day's line: the dotted place, its sticker, or (on a day it rests) the mark of its rest. */
export interface StripLine extends DayLine {
  readonly resting: boolean;
}

/**
 * What the line over the axis draws: `dayLines`, and with them the routines that would have an occurrence if they were
 * not resting, in the person's order, so a routine that was rested turns into its rest and does not vanish.
 */
export const stripLines = (data: RoutineData, date: LocalDate): ReadonlyArray<StripLine> =>
  data.routines.flatMap((routine): ReadonlyArray<StripLine> => {
    const sticker = stickerOn(data.stickers, routine.id, date);
    if (sticker !== undefined || isPlannedDay(routine, data.rests, date))
      return [{ routine, sticker, resting: false }];
    return isPlannedDay(routine, [], date) ? [{ routine, sticker: undefined, resting: true }] : [];
  });

/**
 * The routines the "더 해냄 붙이기" button lists on a day: no occurrence, no sticker, active. Whether the day has come
 * is not asked here (a day ahead lists them too and the press says it has not come); `moreCandidates` is asked as if
 * the day were today.
 */
export const moreOn = (data: RoutineData, date: LocalDate): ReadonlyArray<RoutineState> =>
  moreCandidates(data.routines, data.rests, data.stickers, date, date);

export const isAhead = (date: LocalDate, today: LocalDate): boolean => compareDays(date, today) > 0;

/** A sticker as a calendar cell draws it: the routine's color and whether it is a planned one or a bonus. */
export interface DaySticker {
  readonly id: string;
  readonly routineId: string;
  readonly color: RoutineState["color"];
  readonly kind: StickerState["kind"];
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
      day.push({ id: sticker.id, routineId: routine.id, color: routine.color, kind: sticker.kind });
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
