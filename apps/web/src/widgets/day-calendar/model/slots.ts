/**
 * What a day's cell draws, from the rows of the day: one place per plan, a plan after the last one the cell can hold
 * becomes `+N개`. A postponed plan has no place: its trace is the pen arrow at the foot of the cell. A plan done early earns
 * one acorn on the day it was done. A routine's sticker is not a place: it is a small dot of the routine's color on one
 * line under the places (`dotsOf`), so any number of them leaves the places to the plans (D68).
 */
import type { Entry } from "~/entities/plan-item/index.ts";
import type { DaySticker } from "~/entities/routine/index.ts";
import type { Category } from "~/shared/api/index.ts";
import { kindOf, type RoutineColor } from "@nabom/domain";
import { partsOf, type LocalDate } from "~/shared/lib/dates.ts";
import { tiltOf } from "~/shared/ui/motion/index.ts";

/**
 * The plans a month's cells draw: every one but the to-dos (D108). A to-do has no circle, sticker, title, band, acorn or
 * arrow in a cell, is not in its `+N` and not in its name; its day page still has it, and so do the numbers.
 */
export const cellEntries = (entries: ReadonlyArray<Entry>): ReadonlyArray<Entry> =>
  entries.filter((entry) => kindOf(entry.category) !== "todo");

export type Slot =
  | { readonly kind: "open"; readonly key: string; readonly category: Category }
  | { readonly kind: "done"; readonly key: string; readonly category: Category }
  | { readonly kind: "acorn"; readonly key: string };

/** The places of a cell: two by three. */
export const MAX_PLACES = 6;

/**
 * The places of a day, the stickers first: the plans done (in the order they were written), then the bonus acorns,
 * then the plans still open. A done plan whose key is in `held` is still drawn as a place waiting for its sticker (the
 * day page is open over the calendar; the sticker lands when it closes), and keeps the place its sticker will have.
 */
export const slotsOf = (
  dayEntries: ReadonlyArray<Entry>,
  bonus: ReadonlyArray<Entry>,
  held: ReadonlySet<string>,
): ReadonlyArray<Slot> => {
  const planned = dayEntries.filter((entry) => entry.state !== "postponed");
  const slotOf = (entry: Entry): Slot =>
    entry.state === "done" && !held.has(entry.key)
      ? { kind: "done", key: entry.key, category: entry.category }
      : { kind: "open", key: entry.key, category: entry.category };
  return [
    ...planned.filter((entry) => entry.state === "done").map(slotOf),
    ...bonus.map((entry): Slot => ({ kind: "acorn", key: `acorn:${entry.key}` })),
    ...planned.filter((entry) => entry.state !== "done").map(slotOf),
  ];
};

/** A routine's sticker on a day, as a dot of its color (D68). */
export interface Dot {
  readonly key: string;
  readonly color: RoutineColor;
}

/** The dots of a day: every routine stuck, in the order of the routines (the line draws as many as the tile is wide and says `+N개` for the rest). */
export const dotsOf = (routines: ReadonlyArray<DaySticker>): ReadonlyArray<Dot> =>
  routines.map((sticker) => ({ key: sticker.id, color: sticker.color }));

/** Up to six places; with more, five places and `+N개` in the sixth with the number left over. A tile with room for none draws none (its name says them). */
export const layoutOf = (
  slots: ReadonlyArray<Slot>,
  max: number = MAX_PLACES,
): { readonly shown: ReadonlyArray<Slot>; readonly more: number } =>
  max <= 0
    ? { shown: [], more: 0 }
    : slots.length > max
      ? { shown: slots.slice(0, max - 1), more: slots.length - (max - 1) }
      : { shown: slots, more: 0 };

/**
 * The room each line of a tile takes: the number's line, the emotion's face when it stands under the number, a line of
 * places (the place, 20px, and the gap, 2px; a line holds two), the routine dots' line (12px), the pen arrow's line, a lane
 * of a band each, and the photo's mark at the foot (its line, 20px, and the gap over it).
 */
const NUMBER_LINE = 28;
const FACE_LINE = 20;
const PLACES_LINE = 22;
const DOTS_LINE = 14;
const TRACE_LINE = 24;
const LANE_LINE = 8;
const PHOTO_LINE = 22;
/** A tile this wide or narrower has its emotion's face under its number (`@max-[44px]/cell` of `DayCell`, inside its 2px sides). */
export const FACE_UNDER = 48;

/** What a tile has to draw besides its places. */
export interface TileMarks {
  /** The day has plans to draw (a place each, or a title each on a wide tile). */
  readonly places: boolean;
  readonly dots: boolean;
  readonly trace: boolean;
  readonly photo: boolean;
  /** The emotion's face stands on a line of its own, under the number (a narrow tile with a face). */
  readonly faceLine: boolean;
  readonly lanes: number;
}

/** What a tile draws: how many places (`+N개` in the last when the day has more), how many lines of them (a wide tile writes a title on each), and which of its marks. */
export interface TileFit {
  readonly places: number;
  readonly lines: number;
  /** The emotion's face on its line under the number (a narrow tile); a wide tile has it beside the number and always draws it. */
  readonly face: boolean;
  readonly dots: boolean;
  readonly trace: boolean;
  readonly photo: boolean;
}

/**
 * What a tile of `height` px draws, so nothing in it runs past its foot or lies over another mark (C-1 of the design
 * review of 2026.12.02-3): its number and the lanes of its week's bands, then one line of places when the day has plans,
 * then the emotion's face on its line (a narrow tile), the routine dots, the pen arrow and the photo's mark while each
 * still fits, then more lines of places in the room left. The plans come before the face and the routines: a day that is
 * picked for a plan says first what is planned on it (C-3 of the design review of 2026.12.02-7; QA 2026.12.02-7 P3-3 made
 * a 72px tile with a face and a band draw its dots and none of its plans). What does not fit is not drawn: the tile's name
 * still says it (`일정 1개`, `감정 …`, `루틴 스티커 2개`, `미룬 일 1개`, `사진 있음`). 0 is a tile not measured yet: all.
 */
export const tileFit = (height: number, marks: TileMarks): TileFit => {
  if (height <= 0)
    return {
      places: MAX_PLACES,
      lines: MAX_PLACES / 2,
      face: marks.faceLine,
      dots: marks.dots,
      trace: marks.trace,
      photo: marks.photo,
    };
  let room = height - NUMBER_LINE - marks.lanes * LANE_LINE;
  const takes = (has: boolean, line: number): boolean => {
    if (!has || room < line) return false;
    room -= line;
    return true;
  };
  const placesLine = takes(marks.places, PLACES_LINE);
  const face = takes(marks.faceLine, FACE_LINE);
  const dots = takes(marks.dots, DOTS_LINE);
  const trace = takes(marks.trace, TRACE_LINE);
  const photo = takes(marks.photo, PHOTO_LINE);
  const lines = placesLine ? 1 + Math.floor(room / PLACES_LINE) : 0;
  return { places: Math.min(MAX_PLACES, lines * 2), lines, face, dots, trace, photo };
};

export interface Trace {
  readonly count: number;
  /** The day of the month the first postponed plan went to; none when it went to 언젠가. */
  readonly toDay?: number;
  /** One of the three hand-drawn arrows, fixed by the plan. */
  readonly variant: 0 | 1 | 2;
}

/** Which of the three arrows a tilt picks. */
const arrowOf = (tilt: number): Trace["variant"] => {
  const third = Math.abs(tilt) % 3;
  return third === 1 ? 1 : third === 2 ? 2 : 0;
};

/** The mark a day with postponed plans carries beside its date. */
export const traceOf = (dayEntries: ReadonlyArray<Entry>): Trace | undefined => {
  const moved = dayEntries.filter((entry) => entry.state === "postponed");
  const first = moved[0];
  if (first === undefined) return undefined;
  const to: LocalDate | undefined = first.movedTo?.kind === "date" ? first.movedTo.on : undefined;
  return {
    count: moved.length,
    ...(to === undefined ? {} : { toDay: partsOf(to).day }),
    variant: arrowOf(tiltOf(first.key)),
  };
};

export interface TitleLine {
  readonly key: string;
  readonly title: string;
  readonly category: Category;
  readonly done: boolean;
}

/**
 * What a wide cell writes in the places of the stickers: the titles of the day's plans, one on each of the `lines` its
 * height holds, the ones still open first (they are what is left); when they do not all fit, the last line is `+N개`
 * for the rest (C-6 of the design review of 2026.12.02-7: a tile of 145px wrote two and `+1`). A postponed plan has none
 * (its trace is the arrow).
 */
export const titlesOf = (
  dayEntries: ReadonlyArray<Entry>,
  lines: number,
): { readonly shown: ReadonlyArray<TitleLine>; readonly more: number } => {
  const planned = dayEntries.filter((entry) => entry.state !== "postponed");
  const ordered = [
    ...planned.filter((entry) => entry.state !== "done"),
    ...planned.filter((entry) => entry.state === "done"),
  ];
  const fits = ordered.length <= lines ? ordered.length : Math.max(0, lines - 1);
  return {
    shown: ordered.slice(0, fits).map((entry) => ({
      key: entry.key,
      title: entry.title,
      category: entry.category,
      done: entry.state === "done",
    })),
    more: ordered.length - fits,
  };
};
