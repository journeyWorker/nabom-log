import { Schema } from "effect";
import { Day } from "../day.ts";
import { EmotionFace, EmotionId, EmotionName, Emoji, PhotoId } from "./values.ts";

/**
 * An emotion of the person's list. Hiding takes it out of the choice, not out of the days it was chosen on. One the
 * person added can be deleted (`deleted: true`): it leaves the list and the choice for good, and keeps its name, emoji
 * and place, so the days given it still show it and no other emotion moves into its place.
 */
export const EmotionState = Schema.Struct({
  id: EmotionId,
  name: EmotionName,
  emoji: Emoji,
  order: Schema.Int,
  hidden: Schema.Boolean,
  face: EmotionFace,
  deleted: Schema.optionalKey(Schema.Literal(true)),
});
export type EmotionState = typeof EmotionState.Type;

/** What a day holds that is still there. A day with nothing left has no state. */
export const DayState = Schema.Struct({
  day: Day,
  mood: Schema.optionalKey(EmotionId),
  line: Schema.optionalKey(Schema.String),
  diary: Schema.optionalKey(Schema.String),
  memo: Schema.optionalKey(Schema.String),
});
export type DayState = typeof DayState.Type;

/** What a calendar needs of a day: the mood and the line, and how long the diary and the memo are, not the texts. */
export const DaySummary = Schema.Struct({
  day: Day,
  mood: Schema.optionalKey(EmotionId),
  line: Schema.optionalKey(Schema.String),
  diaryLength: Schema.optionalKey(Schema.Int),
  memoLength: Schema.optionalKey(Schema.Int),
});
export type DaySummary = typeof DaySummary.Type;

export const summaryOfDay = (state: DayState): DaySummary => ({
  day: state.day,
  ...(state.mood === undefined ? {} : { mood: state.mood }),
  ...(state.line === undefined ? {} : { line: state.line }),
  ...(state.diary === undefined ? {} : { diaryLength: state.diary.length }),
  ...(state.memo === undefined ? {} : { memoLength: state.memo.length }),
});

/** A photo that is on a day. `order` says nothing but which photo of the day stands before which (`byPlace`). */
export const PhotoState = Schema.Struct({ id: PhotoId, day: Day, order: Schema.Int });
export type PhotoState = typeof PhotoState.Type;

/** The photos of one day first to last: by `order`, and equal ones (two devices in one millisecond) by id. */
export const byPlace = (
  a: Pick<PhotoState, "id" | "order">,
  b: Pick<PhotoState, "id" | "order">,
): number => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The rows a command decides on. `uploads` holds the ids of the photos this person has uploaded. */
export interface RecordWorld {
  readonly emotions: ReadonlyMap<string, EmotionState>;
  readonly days: ReadonlyMap<string, DayState>;
  readonly photos: ReadonlyMap<string, PhotoState>;
  readonly uploads: ReadonlySet<string>;
}

const builtin = (n: number, name: string, emoji: string): EmotionState => ({
  id: `emo_00000000-0000-7000-8000-${String(n).padStart(12, "0")}`,
  name,
  emoji,
  order: n,
  hidden: false,
  face: "builtin",
});

const LISTLESSNESS = builtin(17, "무기력", "😑");
const FRUSTRATION = builtin(18, "답답함", "😣");

/**
 * The starting point of the fold, not events: no write is needed to have them, and none is deleted.
 */
export const DEFAULT_EMOTIONS: ReadonlyArray<EmotionState> = [
  builtin(1, "뿌듯함", "😎"),
  builtin(2, "행복해", "😄"),
  builtin(3, "평온함", "😌"),
  builtin(4, "여유로움", "🌿"),
  builtin(5, "열정가득", "🔥"),
  builtin(6, "설렘", "🥰"),
  builtin(7, "피곤함", "😴"),
  builtin(8, "속상함", "😢"),
  builtin(9, "즐거움", "🥳"),
  builtin(10, "화남", "😠"),
  builtin(11, "우울함", "😞"),
  builtin(12, "생각많음", "🤔"),
  builtin(13, "무념무상", "😶"),
  builtin(14, "불안함", "😰"),
  builtin(15, "기분좋음", "😊"),
  builtin(16, "그럭저럭괜찮음", "🙂"),
  LISTLESSNESS,
  FRUSTRATION,
];

export const DEFAULT_EMOTION_MAP: ReadonlyMap<string, EmotionState> = new Map(
  DEFAULT_EMOTIONS.map((emotion) => [emotion.id, emotion]),
);

/** The two added in #89 yield to a visible same-named custom emotion. Neither row is changed. */
export const isReplacedBuiltin = (
  emotion: EmotionState,
  catalog: Iterable<EmotionState>,
): boolean => {
  if (emotion.id !== LISTLESSNESS.id && emotion.id !== FRUSTRATION.id) return false;
  const name = emotion.name.normalize();
  for (const entry of catalog) {
    if (
      !DEFAULT_EMOTION_MAP.has(entry.id) &&
      !entry.hidden &&
      entry.deleted !== true &&
      entry.name.normalize() === name
    )
      return true;
  }
  return false;
};

/**
 * The place of every emotion of a person, from the places stored for them: an emotion they added (a deleted one too),
 * and one they started with once they changed it (named, hid or ordered it), has its stored place. One they started
 * with and never changed takes, in the order they start in, the first place no other emotion holds. A person's places
 * run 1…n with none missing, so the original eight stand where they started, and newer defaults stand after every
 * emotion the person had when they arrived, the ones they added and the order they gave included;
 * an emotion added after them has the place after the last one, so it stands after them.
 */
export const emotionPlaces = (stored: ReadonlyMap<string, number>): ReadonlyMap<string, number> => {
  const places = new Map(stored);
  const held = new Set(stored.values());
  let free = 1;
  for (const emotion of DEFAULT_EMOTIONS) {
    if (places.has(emotion.id)) continue;
    while (held.has(free)) free += 1;
    places.set(emotion.id, free);
    held.add(free);
  }
  return places;
};

/** The emotions of a person: the ones stored for them, and the ones they started with and never changed, each in its place. */
export const emotionsOf = (
  stored: ReadonlyArray<EmotionState>,
): ReadonlyMap<string, EmotionState> => {
  const kept = new Map(stored.map((each) => [each.id, each]));
  const places = emotionPlaces(new Map(stored.map((each) => [each.id, each.order])));
  return new Map([
    ...DEFAULT_EMOTIONS.map(
      (each) =>
        [
          each.id,
          kept.get(each.id) ?? { ...each, order: places.get(each.id) ?? each.order },
        ] as const,
    ),
    ...kept,
  ]);
};

export const EMPTY_RECORD: RecordWorld = {
  emotions: DEFAULT_EMOTION_MAP,
  days: new Map(),
  photos: new Map(),
  uploads: new Set(),
};
