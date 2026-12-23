import {
  type DayState,
  Day,
  EmotionFace,
  EmotionId,
  EmotionName,
  Emoji,
  type EmotionState,
  PhotoId,
  type PhotoState,
} from "@nabom/domain";
import { Effect, Schema } from "effect";
import type { dayEntries, moods, photos } from "./schema/record.ts";

export type DayEntryRow = typeof dayEntries.$inferInsert;
export type MoodRow = typeof moods.$inferInsert;
export type PhotoRow = typeof photos.$inferInsert;

const DayColumns = Schema.Struct({
  day: Day,
  mood: Schema.NullOr(EmotionId),
  line: Schema.NullOr(Schema.String),
  diary: Schema.NullOr(Schema.String),
  memo: Schema.NullOr(Schema.String),
});
const MoodColumns = Schema.Struct({
  id: EmotionId,
  name: EmotionName,
  emoji: Emoji,
  position: Schema.Int,
  hidden: Schema.Int,
  face: EmotionFace,
  deleted: Schema.Int,
});
const PhotoColumns = Schema.Struct({ id: PhotoId, day: Day, position: Schema.Int });

const decodeDay = Schema.decodeUnknownEffect(DayColumns);
const decodeMood = Schema.decodeUnknownEffect(MoodColumns);
const decodePhoto = Schema.decodeUnknownEffect(PhotoColumns);

/** The day a stored row holds. A row whose columns do not read is the store failing, not a day. */
export const dayOfRow = (row: unknown) =>
  Effect.map(decodeDay(row), (r): DayState => ({
    day: r.day,
    ...(r.mood === null ? {} : { mood: r.mood }),
    ...(r.line === null ? {} : { line: r.line }),
    ...(r.diary === null ? {} : { diary: r.diary }),
    ...(r.memo === null ? {} : { memo: r.memo }),
  }));

export const emotionOfRow = (row: unknown) =>
  Effect.map(decodeMood(row), (r): EmotionState => ({
    id: r.id,
    name: r.name,
    emoji: r.emoji,
    order: r.position,
    hidden: r.hidden !== 0,
    face: r.face,
    ...(r.deleted === 0 ? {} : { deleted: true as const }),
  }));

export const photoOfRow = (row: unknown) =>
  Effect.map(decodePhoto(row), (r): PhotoState => ({ id: r.id, day: r.day, order: r.position }));

export const rowOfDay = (owner: string, state: DayState): DayEntryRow => ({
  owner,
  day: state.day,
  mood: state.mood ?? null,
  line: state.line ?? null,
  diary: state.diary ?? null,
  memo: state.memo ?? null,
});

export const rowOfEmotion = (owner: string, state: EmotionState): MoodRow => ({
  owner,
  id: state.id,
  name: state.name,
  emoji: state.emoji,
  position: state.order,
  hidden: state.hidden ? 1 : 0,
  face: state.face,
  deleted: state.deleted === true ? 1 : 0,
});

export const rowOfPhoto = (owner: string, state: PhotoState): PhotoRow => ({
  owner,
  id: state.id,
  day: state.day,
  position: state.order,
});
