import { Schema } from "effect";
import { Day } from "../day.ts";
import { EmotionFace, EmotionId, EmotionName, Emoji, PhotoId } from "./values.ts";

/** An emotion of the person's list. It is never deleted: hiding takes it out of the choice, not out of the days it was chosen on. */
export const EmotionState = Schema.Struct({
  id: EmotionId,
  name: EmotionName,
  emoji: Emoji,
  order: Schema.Int,
  hidden: Schema.Boolean,
  face: EmotionFace,
});
export type EmotionState = typeof EmotionState.Type;

/** What a day holds that is still there. A day with nothing left has no state. */
export const DayState = Schema.Struct({
  day: Day,
  mood: Schema.optionalKey(EmotionId),
  line: Schema.optionalKey(Schema.String),
  diary: Schema.optionalKey(Schema.String),
});
export type DayState = typeof DayState.Type;

/** What a calendar needs of a day: the mood and the line, and how long the diary is, not the diary. */
export const DaySummary = Schema.Struct({
  day: Day,
  mood: Schema.optionalKey(EmotionId),
  line: Schema.optionalKey(Schema.String),
  diaryLength: Schema.optionalKey(Schema.Int),
});
export type DaySummary = typeof DaySummary.Type;

export const summaryOfDay = (state: DayState): DaySummary => ({
  day: state.day,
  ...(state.mood === undefined ? {} : { mood: state.mood }),
  ...(state.line === undefined ? {} : { line: state.line }),
  ...(state.diary === undefined ? {} : { diaryLength: state.diary.length }),
});

/** A photo that is on a day, in the order it was put there. */
export const PhotoState = Schema.Struct({ id: PhotoId, day: Day, order: Schema.Int });
export type PhotoState = typeof PhotoState.Type;

/** The rows a command decides on. `uploads` holds the ids of the photos this person has uploaded. */
export interface RecordWorld {
  readonly emotions: ReadonlyMap<string, EmotionState>;
  readonly days: ReadonlyMap<string, DayState>;
  readonly photos: ReadonlyMap<string, PhotoState>;
  readonly uploads: ReadonlySet<string>;
}

const builtin = (n: number, name: string, emoji: string): EmotionState => ({
  id: `emo_00000000-0000-7000-8000-00000000000${n}`,
  name,
  emoji,
  order: n,
  hidden: false,
  face: "builtin",
});

/** Everyone starts with these eight. They are the starting point of the fold, not events: no write is needed to have them. */
export const DEFAULT_EMOTIONS: ReadonlyArray<EmotionState> = [
  builtin(1, "뿌듯함", "😎"),
  builtin(2, "행복해", "😄"),
  builtin(3, "평온함", "😌"),
  builtin(4, "여유로움", "🌿"),
  builtin(5, "열정가득", "🔥"),
  builtin(6, "설렘", "🥰"),
  builtin(7, "피곤함", "😴"),
  builtin(8, "속상함", "😢"),
];

export const DEFAULT_EMOTION_MAP: ReadonlyMap<string, EmotionState> = new Map(
  DEFAULT_EMOTIONS.map((emotion) => [emotion.id, emotion]),
);

export const EMPTY_RECORD: RecordWorld = {
  emotions: DEFAULT_EMOTION_MAP,
  days: new Map(),
  photos: new Map(),
  uploads: new Set(),
};
