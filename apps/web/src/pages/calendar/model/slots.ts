/**
 * What a day's cell draws, from the rows of the day: one place per plan, a plan after the last one the cell can hold
 * becomes `+N개`. A postponed plan has no place: its trace is the pen arrow at the foot of the cell. A plan done early earns
 * one acorn on the day it was done. A routine's sticker on a day it was planned is not a place: it is a small dot of the
 * routine's color on one line under the places (`dotsOf`), so any number of them leaves the places to the plans; a
 * routine done on a day it was not planned is an acorn, a place like the plan's bonus.
 */
import type { Entry } from "~/entities/plan-item/index.ts";
import type { DaySticker } from "~/entities/routine/index.ts";
import type { Category } from "~/shared/api/index.ts";
import type { RoutineColor } from "@nabom/domain";
import { partsOf, type LocalDate } from "~/shared/lib/dates.ts";
import { tiltOf } from "~/shared/ui/motion/index.ts";

export type Slot =
  | { readonly kind: "open"; readonly key: string }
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
  routines: ReadonlyArray<DaySticker> = [],
): ReadonlyArray<Slot> => {
  const planned = dayEntries.filter((entry) => entry.state !== "postponed");
  const slotOf = (entry: Entry): Slot =>
    entry.state === "done" && !held.has(entry.key)
      ? { kind: "done", key: entry.key, category: entry.category }
      : { kind: "open", key: entry.key };
  return [
    ...planned.filter((entry) => entry.state === "done").map(slotOf),
    ...bonus.map((entry): Slot => ({ kind: "acorn", key: `acorn:${entry.key}` })),
    ...routines
      .filter((sticker) => sticker.kind === "more")
      .map((sticker): Slot => ({ kind: "acorn", key: `acorn:${sticker.id}` })),
    ...planned.filter((entry) => entry.state !== "done").map(slotOf),
  ];
};

/** A routine's planned sticker on a day, as the dot of its color. */
export interface Dot {
  readonly key: string;
  readonly color: RoutineColor;
}

/** The most dots a cell draws: the line is one, and the cell is about 55px wide. */
export const MAX_DOTS = 6;

/** The dots of a day: the routines it was planned for and stuck, in the order of the routines. */
export const dotsOf = (routines: ReadonlyArray<DaySticker>): ReadonlyArray<Dot> =>
  routines
    .filter((sticker) => sticker.kind === "planned")
    .slice(0, MAX_DOTS)
    .map((sticker) => ({ key: sticker.id, color: sticker.color }));

/** Up to six places; with more, five places and `+N개` in the sixth with the number left over. */
export const layoutOf = (
  slots: ReadonlyArray<Slot>,
): { readonly shown: ReadonlyArray<Slot>; readonly more: number } =>
  slots.length > MAX_PLACES
    ? { shown: slots.slice(0, MAX_PLACES - 1), more: slots.length - (MAX_PLACES - 1) }
    : { shown: slots, more: 0 };

export interface Trace {
  readonly count: number;
  /** The day of the month the first postponed plan went to; none when it went to 언젠가. */
  readonly toDay?: number;
  /** One of the three hand-drawn arrows, fixed by the plan. */
  readonly variant: 0 | 1 | 2;
}

/** The mark a day with postponed plans carries beside its date. */
export const traceOf = (dayEntries: ReadonlyArray<Entry>): Trace | undefined => {
  const moved = dayEntries.filter((entry) => entry.state === "postponed");
  const first = moved[0];
  if (first === undefined) return undefined;
  const to: LocalDate | undefined = first.movedTo?.kind === "date" ? first.movedTo.on : undefined;
  return {
    count: moved.length,
    ...(to === undefined ? {} : { toDay: partsOf(to).day }),
    variant: (Math.abs(tiltOf(first.key)) % 3) as 0 | 1 | 2,
  };
};

/** The most titles a wide cell (96px and over) writes: one line each. */
export const MAX_TITLES = 2;

export interface TitleLine {
  readonly key: string;
  readonly title: string;
  readonly category: Category;
  readonly done: boolean;
}

/**
 * What a wide cell writes in the places of the stickers: the titles of the day's plans, two at most, the ones still open
 * first (they are what is left), and `+N개` for the rest. A postponed plan has none (its trace is the arrow).
 */
export const titlesOf = (
  dayEntries: ReadonlyArray<Entry>,
): { readonly shown: ReadonlyArray<TitleLine>; readonly more: number } => {
  const planned = dayEntries.filter((entry) => entry.state !== "postponed");
  const ordered = [
    ...planned.filter((entry) => entry.state !== "done"),
    ...planned.filter((entry) => entry.state === "done"),
  ];
  return {
    shown: ordered.slice(0, MAX_TITLES).map((entry) => ({
      key: entry.key,
      title: entry.title,
      category: entry.category,
      done: entry.state === "done",
    })),
    more: Math.max(0, ordered.length - MAX_TITLES),
  };
};
