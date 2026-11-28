import { monthOfDay } from "./calendar.ts";
import type { DayState } from "./record/state.ts";
import type { PlanItemState } from "./schedule/state.ts";

/**
 * What is still there, by where it is found. A fact that was taken away (a mood cleared, a diary emptied, a photo
 * detached, a sticker taken off, a plan turned back to not done) is not in these lists; the journal keeps it, and it
 * does not count (empty-entry-rule).
 */
export interface RecordedSources {
  /** Days with a mood, a line or a diary that is left. */
  readonly days: ReadonlyArray<DayState>;
  /** The day of each photo that is on a day. */
  readonly photoDays: ReadonlyArray<string>;
  /** The day of each sticker, planned or bonus. */
  readonly stickerDays: ReadonlyArray<string>;
  /** The day each plan was done: its own day, not the one it was marked on. */
  readonly doneDays: ReadonlyArray<string>;
}

const written = (text: string | undefined): boolean => text !== undefined && text.trim() !== "";

/** The day a plan that is done is recorded on: the day it was done, else the day it was planned for. */
export const doneDayOf = (item: PlanItemState): string | undefined =>
  item.outcome !== "done"
    ? undefined
    : (item.doneOn ?? (item.placement.kind === "date" ? item.placement.on : undefined));

/** The days of a month that hold anything that is left: a mood, a line, a diary, a photo, a sticker, a plan done. Sorted. */
export const recordedDays = (sources: RecordedSources, month: string): ReadonlyArray<string> => {
  const found = new Set<string>();
  for (const day of sources.days)
    if (day.mood !== undefined || written(day.line) || written(day.diary)) found.add(day.day);
  for (const day of [...sources.photoDays, ...sources.stickerDays, ...sources.doneDays])
    found.add(day);
  return [...found].filter((day) => monthOfDay(day) === month).toSorted();
};

export const recordedDayCount = (sources: RecordedSources, month: string): number =>
  recordedDays(sources, month).length;
