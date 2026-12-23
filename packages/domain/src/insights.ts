import { Schema } from "effect";
import { bonusCount } from "./bonus.ts";
import { compareDays, monthBounds, monthOfDay } from "./calendar.ts";
import { Day, Month } from "./day.ts";
import { byPlace, type DayState, type PhotoState } from "./record/state.ts";
import { EmotionId, PhotoId } from "./record/values.ts";
import { doneDays, routineAchievement } from "./routine/metrics.ts";
import type { RestRow, RoutineState, StickerState } from "./routine/state.ts";
import { RoutineId } from "./routine/values.ts";
import { completion, type OccurrenceFact, recovered } from "./schedule/metrics.ts";
import type { OverrideState, PlanItemState } from "./schedule/state.ts";

/**
 * The numbers of a month and the lists behind them (ADR 0005 decision 5): pure functions of the facts, so the server
 * and the device that hold the same facts say the same. They count; they never judge. Nothing here says "all done", a
 * percentage or a streak (docs/design/decisions.md D19): a screen that wants a sentence has only counts to make it from.
 */

/** The facts of one month a plan's numbers are made from. */
export interface PlanSources {
  readonly month: string;
  /** The day the numbers are as of: today. A plan whose day has not come yet is not in them. */
  readonly asOf: string;
  /** The dated plans placed in the month, and those done in it, that were not moved on. */
  readonly items: ReadonlyArray<PlanItemState>;
  /** The occurrences of the repeats in the month, with what was recorded on each. */
  readonly occurrences: ReadonlyArray<OccurrenceFact>;
  /** What was recorded on occurrences done in the month, whatever day the rule made them. */
  readonly overrides: ReadonlyArray<OverrideState>;
}

export const PlanNumbers = Schema.Struct({
  /** The plans of the month whose day has come: less those moved on, taken out, or done before their day. */
  planned: Schema.Int,
  done: Schema.Int,
  /** Not done: a plan of the day or before, still open. It is in `planned`. */
  open: Schema.Int,
  /** Plans postponed at least once that were done in the month. */
  recovered: Schema.Int,
  /** Plans done before their day. In no `planned`. A routine's sticker is never one (D68). */
  bonus: Schema.Int,
  /** To-dos of the someday list ticked in the month (D69): they have no day, and are in no `planned`, no `done` and no calendar. */
  todos: Schema.Int,
});
export type PlanNumbers = typeof PlanNumbers.Type;

/** `planned`, `done`, `open`, `recovered`, `bonus` and `todos` of a month as of a day. */
export const planNumbers = (sources: PlanSources): PlanNumbers => {
  const period = monthBounds(sources.month);
  const { planned, done, open } = completion(
    sources.items,
    sources.occurrences,
    period,
    sources.asOf,
  );
  return {
    planned,
    done,
    open,
    recovered: recovered(sources.items, sources.month),
    bonus: bonusCount(sources.items, sources.overrides, sources.month),
    todos: sources.items.filter(
      (item) =>
        item.placement.kind === "someday" &&
        item.outcome === "done" &&
        item.somedayDoneOn !== undefined &&
        monthOfDay(item.somedayDoneOn) === sources.month,
    ).length,
  };
};

export const RoutineNumbers = Schema.Struct({
  routineId: RoutineId,
  /** The occurrences from the first of the month through the day it is as of (or the last of the month). 0 for a routine with no weekday. */
  occurrences: Schema.Int,
  /** The occurrences with a sticker. */
  stuck: Schema.Int,
  /** The days of the month through the day it is as of the routine has a sticker on, whatever the weekdays (D68). */
  done: Schema.Int,
});
export type RoutineNumbers = typeof RoutineNumbers.Type;

/** For each routine that had an occurrence or a day done in the month: the numbers, in the routines' order. */
export const routineNumbers = (
  routines: ReadonlyArray<RoutineState>,
  rests: ReadonlyArray<RestRow>,
  stickers: ReadonlyArray<StickerState>,
  month: string,
  asOf: string,
): ReadonlyArray<RoutineNumbers> =>
  routines
    .toSorted((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
    .flatMap((routine) => {
      const own = stickers.filter((sticker) => sticker.routineId === routine.id);
      const period = monthBounds(month);
      const { occurrences, stuck } = routineAchievement(
        [routine],
        rests.filter((rest) => rest.routineId === routine.id),
        own,
        period,
        asOf,
      );
      const done = doneDays(own, routine.id, period, asOf);
      return occurrences === 0 && done === 0
        ? []
        : [{ routineId: routine.id, occurrences, stuck, done }];
    });

export const MoodCount = Schema.Struct({ emotionId: EmotionId, days: Schema.Int });
export type MoodCount = typeof MoodCount.Type;

/** The days each emotion was the day's mood: how many days there are for each emotion, from the days that have one. */
export const moodCounts = (days: ReadonlyArray<DayState>): ReadonlyArray<MoodCount> => {
  const counts = new Map<string, number>();
  for (const day of days)
    if (day.mood !== undefined) counts.set(day.mood, (counts.get(day.mood) ?? 0) + 1);
  return [...counts].map(([emotionId, count]) => ({ emotionId, days: count }));
};

/**
 * The emotions of a month by their days, most first; the ones that tie keep the order of the emotion list (`order`, the
 * ids first to last). The first is the top mood: none when no day has a mood. A hidden emotion with days is in it.
 */
export const moodDistribution = (
  counts: ReadonlyArray<MoodCount>,
  order: ReadonlyArray<string>,
): { readonly moods: ReadonlyArray<MoodCount>; readonly topMood?: string } => {
  const rank = (id: string): number => {
    const at = order.indexOf(id);
    return at < 0 ? order.length : at;
  };
  const moods = counts
    .filter((count) => count.days > 0)
    .toSorted(
      (a, b) =>
        b.days - a.days ||
        rank(a.emotionId) - rank(b.emotionId) ||
        (a.emotionId < b.emotionId ? -1 : 1),
    );
  const top = moods[0];
  return top === undefined ? { moods } : { moods, topMood: top.emotionId };
};

export const PhotoPlace = Schema.Struct({ id: PhotoId, day: Day });
export type PhotoPlace = typeof PhotoPlace.Type;

/** The latest `count` photos of a day-ordered list: the latest day first, and on a day the one put on last. */
export const recentPhotos = (
  photos: ReadonlyArray<PhotoState>,
  count: number,
): ReadonlyArray<PhotoPlace> =>
  photos
    .toSorted((a, b) => compareDays(b.day, a.day) || byPlace(b, a))
    .slice(0, count)
    .map((photo) => ({ id: photo.id, day: photo.day }));

/** How many photos a card shows; the rest are a count. */
export const CARD_PHOTOS = 3;
/** How many lines of a diary a card shows. */
export const CARD_LINES = 2;
const LINE_LENGTH = 200;

export const MomentCard = Schema.Struct({
  day: Day,
  mood: Schema.optionalKey(EmotionId),
  /** The first two lines of the diary. A card has these, or the day's line when it has no diary. */
  diaryLines: Schema.optionalKey(Schema.Array(Schema.String)),
  line: Schema.optionalKey(Schema.String),
  /** The first photos of the day, in the order they were put there. */
  photos: Schema.Array(PhotoId),
  /** Where each of those stands among the day's (`PhotoState.order`): a device puts a photo it has not sent between them. */
  photoOrders: Schema.Array(Schema.Int),
  /** The photos after those: `+2`. */
  morePhotos: Schema.Int,
});
export type MomentCard = typeof MomentCard.Type;

const leadOf = (diary: string): ReadonlyArray<string> =>
  diary
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(0, CARD_LINES)
    .map((line) => line.slice(0, LINE_LENGTH));

/**
 * The cards of the days that have a photo or a diary that is not blanks, the latest day first. A day with only a mood or
 * a line has none. It reads what is left: a day whose photos were taken off and whose diary was emptied is not here.
 */
export const momentCards = (
  days: ReadonlyArray<DayState>,
  photos: ReadonlyArray<PhotoState>,
): ReadonlyArray<MomentCard> => {
  const photosByDay = new Map<string, Array<PhotoState>>();
  for (const photo of photos)
    photosByDay.set(photo.day, [...(photosByDay.get(photo.day) ?? []), photo]);
  const dayStates = new Map(days.map((day) => [day.day, day]));
  const all = new Set([...photosByDay.keys(), ...dayStates.keys()]);
  const cards: Array<MomentCard> = [];
  for (const day of all) {
    const state = dayStates.get(day);
    const lines = state?.diary === undefined ? [] : leadOf(state.diary);
    const own = (photosByDay.get(day) ?? []).toSorted(byPlace);
    if (own.length === 0 && lines.length === 0) continue;
    cards.push({
      day,
      ...(state?.mood === undefined ? {} : { mood: state.mood }),
      ...(lines.length > 0
        ? { diaryLines: lines }
        : state?.line === undefined
          ? {}
          : { line: state.line }),
      photos: own.slice(0, CARD_PHOTOS).map((photo) => photo.id),
      photoOrders: own.slice(0, CARD_PHOTOS).map((photo) => photo.order),
      morePhotos: Math.max(0, own.length - CARD_PHOTOS),
    });
  }
  return cards.toSorted((a, b) => compareDays(b.day, a.day));
};

/** The one a month of insights is made of: the plan's numbers, and the blocks that were asked for. */
export const MonthInsight = Schema.Struct({
  month: Month,
  asOf: Day,
  ...PlanNumbers.fields,
  routines: Schema.optionalKey(Schema.Array(RoutineNumbers)),
  moods: Schema.optionalKey(Schema.Array(MoodCount)),
  topMood: Schema.optionalKey(EmotionId),
  photos: Schema.optionalKey(Schema.Array(PhotoPlace)),
  moments: Schema.optionalKey(Schema.Array(MomentCard)),
});
export type MonthInsight = typeof MonthInsight.Type;
