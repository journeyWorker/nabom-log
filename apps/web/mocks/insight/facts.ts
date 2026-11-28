/**
 * What `insight` reads, taken from the mock's own rows the way the server's reader takes it from its tables
 * (`packages/adapters/src/sql-d1/insight-reader.ts`): only the rows a month's numbers need. The rows of the other
 * plugins are read here and never written.
 */
import {
  DEFAULT_EMOTION_MAP,
  monthBounds,
  monthOfDay,
  occurrencesBetween,
  type DayState,
  type MoodCount,
  type OccurrenceFact,
  type OverrideState,
  type PhotoState,
  type PlanItemState,
  type StickerState,
} from "@nabom/domain";
import type { MockState } from "../types.ts";

/** The facts of one month the plan's numbers are made from. */
export interface PlanFacts {
  readonly items: ReadonlyArray<PlanItemState>;
  readonly occurrences: ReadonlyArray<OccurrenceFact>;
  readonly overrides: ReadonlyArray<OverrideState>;
  readonly stickers: ReadonlyArray<StickerState>;
}

const within = (day: string | undefined, from: string, to: string): boolean =>
  day !== undefined && day >= from && day <= to;

export const planFacts = (state: MockState, month: string): PlanFacts => {
  const { from, to } = monthBounds(month);
  const items = state.items.filter(
    (item) =>
      item.movedTo === undefined &&
      item.placement.kind === "date" &&
      (within(item.placement.on, from, to) ||
        (item.outcome === "done" && within(item.doneOn, from, to))),
  );
  const overrides = state.overrides.filter(
    (override) =>
      within(override.originalDate, from, to) ||
      (override.outcome === "done" && within(override.doneOn, from, to)),
  );
  const occurrences = occurrencesBetween(
    state.series.filter((series) => series.start <= to),
    state.overrides,
    from,
    to,
  ).map((view) => ({ originalDate: view.originalDate, override: view.override }));
  const stickers = state.routine.stickers.filter((sticker) => within(sticker.on, from, to));
  return { items, occurrences, overrides, stickers };
};

export const moodCounts = (state: MockState, month: string): ReadonlyArray<MoodCount> => {
  const { from, to } = monthBounds(month);
  const counts = new Map<string, number>();
  for (const day of state.record.days)
    if (day.mood !== undefined && within(day.day, from, to))
      counts.set(day.mood, (counts.get(day.mood) ?? 0) + 1);
  return [...counts].map(([emotionId, days]) => ({ emotionId, days }));
};

/** The ids of the person's emotions, first to last: the eight everyone starts with, then the person's own. */
export const emotionOrder = (state: MockState): ReadonlyArray<string> => {
  const placed = new Map<string, number>([
    ...[...DEFAULT_EMOTION_MAP.values()].map((each) => [each.id, each.order] as const),
    ...state.record.emotions.map((each) => [each.id, each.order] as const),
  ]);
  return [...placed].toSorted((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
};

export const latestPhotos = (state: MockState, month: string): ReadonlyArray<PhotoState> => {
  const { from, to } = monthBounds(month);
  return state.record.photos.filter((photo) => within(photo.day, from, to));
};

export const momentFacts = (
  state: MockState,
  month: string,
): { readonly days: ReadonlyArray<DayState>; readonly photos: ReadonlyArray<PhotoState> } => {
  const { from, to } = monthBounds(month);
  return {
    days: state.record.days.filter((day) => within(day.day, from, to)),
    photos: latestPhotos(state, month),
  };
};

/** The months (bounds included) that have a day with a photo or a diary that is not blanks, the latest first. */
export const monthsWithMoments = (
  state: MockState,
  bounds: { readonly from?: string; readonly to?: string },
): ReadonlyArray<string> => {
  const days = [
    ...state.record.days
      .filter((day) => (day.diary ?? "").replaceAll(/[ \t\r\n]/g, "") !== "")
      .map((day) => day.day),
    ...state.record.photos.map((photo) => photo.day),
  ];
  return [...new Set(days.map(monthOfDay))]
    .filter(
      (month) =>
        (bounds.from === undefined || month >= bounds.from) &&
        (bounds.to === undefined || month <= bounds.to),
    )
    .toSorted()
    .toReversed();
};
