import {
  DayState,
  DaySummary,
  Day,
  Diary,
  EmotionId,
  EmotionName,
  EmotionState,
  Emoji,
  Line,
  Memo,
  PhotoId,
  PhotoOrder,
  PhotoState,
} from "@nabom/domain";
import { definePort, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import { EmotionConflict, EmotionNotFound, PhotoConflict, PhotoNotFound } from "./errors.ts";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS, KEY_ERRORS, WRITE_AUTH_ERRORS } from "./operation-errors.ts";

/** What a calendar reads of a day: the mood, the line and how long the diary and the memo are. The texts themselves are `days.get`. */
export { DaySummary };

/** What a day holds that is still there. A day with nothing left is `{ day }`. The mood is the id of an emotion, which a hidden one keeps. */
export const DayRecord = DayState;
export type DayRecord = typeof DayRecord.Type;

/**
 * An emotion of your list, hidden and deleted ones included: a day keeps the face it was given. A deleted one has
 * `deleted: true` and is no more one to choose, name, hide or show.
 */
export const Emotion = EmotionState;
export type Emotion = typeof Emotion.Type;

export const Photo = PhotoState;
export type Photo = typeof Photo.Type;

/** A day that has come: nothing is felt, written or photographed for a day that is ahead. The memo alone may be of one. */
const dayWrite = { id: Day, today: Day } as const;

export const MoodChoice = Schema.Struct({ ...dayWrite, emotionId: EmotionId });
export const MoodClear = Schema.Struct(dayWrite);
/** One line of up to 100 characters with no line break; an empty one takes the line away. */
export const LineWrite = Schema.Struct({ ...dayWrite, text: Line });
/** The whole diary of the day, up to 10000 characters; blanks only takes the diary away. Each save is a version in the journal. */
export const DiaryWrite = Schema.Struct({ ...dayWrite, text: Diary });
/** The whole memo of any day, one that is ahead too, up to 2000 characters; blanks only takes it away. Each save is a version in the journal. */
export const MemoWrite = Schema.Struct({ ...dayWrite, text: Memo });

export const NewEmotion = Schema.Struct({
  id: EmotionId,
  name: EmotionName,
  emoji: Emoji,
  today: Day,
});
export const EmotionChange = Schema.Struct({
  id: EmotionId,
  name: Schema.optionalKey(EmotionName),
  emoji: Schema.optionalKey(Emoji),
  today: Day,
});
export const EmotionRef = Schema.Struct({ id: EmotionId, today: Day });
/**
 * The emotions first to last, hidden ones too: the ones it leaves out stand after them as they were, a name of no emotion is
 * passed over, and a name twice or more than 500 names are refused (`list-order.ts`).
 */
export const ReorderEmotions = Schema.Struct({ order: Schema.Array(EmotionId), today: Day });

/**
 * `order` puts the photo among the ones of its day (only which is before which). Without one, or with one more than a day
 * ahead of the server's clock, it goes after the ones that are there.
 */
export const PhotoAttach = Schema.Struct({
  id: PhotoId,
  day: Day,
  today: Day,
  order: Schema.optionalKey(PhotoOrder),
});
export const PhotoDetach = Schema.Struct({ id: PhotoId, today: Day });
export const PhotoRef = Schema.Struct({ id: PhotoId });

const write = {
  effect: "write",
  schemaVersion: "1.0",
  idempotency: "replay-safe",
  key: "required",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
} as const;

const read = {
  effect: "read",
  schemaVersion: "1.0",
  idempotency: "none",
  key: "none",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
} as const;

const dayErrors = [
  ...WRITE_AUTH_ERRORS,
  ...KEY_ERRORS,
  InputInvalid,
  EmotionNotFound,
  EmotionConflict,
  StoreFailed,
] as const;

const emotionErrors = [
  ...WRITE_AUTH_ERRORS,
  ...KEY_ERRORS,
  EmotionNotFound,
  EmotionConflict,
  StoreFailed,
] as const;

const photoErrors = [
  ...WRITE_AUTH_ERRORS,
  ...KEY_ERRORS,
  PhotoNotFound,
  PhotoConflict,
  StoreFailed,
] as const;

/**
 * The `record` plugin's port: what a day holds (the mood, the line, the diary, the memo, the photos) and the person's list of
 * emotions. Every write is a fact in the journal; the days keep what is left, the journal keeps what was done. The
 * bytes of a photo do not pass here: `POST /v1/photos` takes the file (multipart) and `GET /v1/photos/{id}/image` and
 * `/thumbnail` give it back to its owner only (ADR 0010); this port attaches an uploaded photo to a day and takes it off.
 */
export const RecordSpec = definePort("record/Record", {
  version: 1,
  stability: "alpha",
  suite: "record/Record@1",
  collections: {
    days: {
      id: Day,
      item: DaySummary,
      query: {
        where: { day: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte", "$in"] } },
        sort: ["day"],
        include: [],
        maxLimit: 200,
      },
      operations: {
        list: {
          ...read,
          summary:
            "List the days that hold something that is left, with conditions; the diary and the memo are only their lengths here",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        get: {
          ...read,
          summary:
            "Read one day whole, with its diary and its memo; a day with nothing left is just its day",
          output: DayRecord,
          errors: [...AUTH_ERRORS, InputInvalid, StoreFailed],
          examples: [],
        },
        mood: {
          ...write,
          on: "item",
          summary: "Choose the emotion of a day that has come; another choice replaces it",
          input: MoodChoice,
          output: DayRecord,
          errors: dayErrors,
          examples: [],
        },
        "clear-mood": {
          ...write,
          on: "item",
          effect: "destructive",
          summary: "Take the emotion off a day; the journal keeps that it was chosen and taken off",
          input: MoodClear,
          output: DayRecord,
          errors: dayErrors,
          examples: [],
        },
        line: {
          ...write,
          on: "item",
          summary: "Write the line of a day that has come; an empty one takes it away",
          input: LineWrite,
          output: DayRecord,
          errors: dayErrors,
          examples: [],
        },
        diary: {
          ...write,
          on: "item",
          summary:
            "Save the diary of a day that has come, whole; the last save is what the day shows",
          input: DiaryWrite,
          output: DayRecord,
          errors: dayErrors,
          examples: [],
        },
        memo: {
          ...write,
          on: "item",
          summary:
            "Save the memo of a day, one that has not come too, whole; blanks take it away, and the last save is what the day shows",
          input: MemoWrite,
          output: DayRecord,
          errors: dayErrors,
          examples: [],
        },
      },
    },
    emotions: {
      id: EmotionId,
      item: Emotion,
      query: { where: {}, sort: ["order"], include: [], maxLimit: 200 },
      operations: {
        list: {
          ...read,
          summary: "List your emotions, hidden ones too",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        create: {
          ...write,
          summary: "Add an emotion: a name of one to eight characters and one emoji",
          input: NewEmotion,
          output: Emotion,
          errors: emotionErrors,
          examples: [],
        },
        update: {
          ...write,
          summary:
            "Change the name or the emoji of an emotion; the days it was chosen on show the new ones",
          input: EmotionChange,
          output: Emotion,
          errors: emotionErrors,
          examples: [],
        },
        hide: {
          ...write,
          on: "item",
          summary: "Take an emotion out of the choice; the days it was chosen on keep it",
          input: EmotionRef,
          output: Emotion,
          errors: emotionErrors,
          examples: [],
        },
        show: {
          ...write,
          on: "item",
          summary: "Bring a hidden emotion back into the choice",
          input: EmotionRef,
          output: Emotion,
          errors: emotionErrors,
          examples: [],
        },
        delete: {
          ...write,
          effect: "destructive",
          summary:
            "Delete an emotion you added: it leaves your list for good, and the days it was chosen on keep it",
          input: EmotionRef,
          output: Emotion,
          errors: emotionErrors,
          examples: [],
        },
        reorder: {
          ...write,
          summary:
            "Put the emotions in this order; the ones it leaves out stand after them as they were",
          input: ReorderEmotions,
          output: Schema.Struct({ order: Schema.Array(EmotionId) }),
          errors: [...emotionErrors, InputInvalid],
          examples: [],
        },
      },
    },
    photos: {
      id: PhotoId,
      item: Photo,
      query: {
        where: { day: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte", "$in"] } },
        sort: ["day"],
        include: [],
        maxLimit: 200,
      },
      operations: {
        list: {
          ...read,
          surfaces: ["http", "mcp"],
          summary:
            "List the photos that are on days, with conditions; each has its day and an order that only says which comes first on it",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        attach: {
          ...write,
          surfaces: ["http"],
          on: "item",
          summary: "Put an uploaded photo on a day that has come; a photo is on one day only",
          input: PhotoAttach,
          output: Photo,
          errors: [...photoErrors, InputInvalid],
          examples: [],
        },
        detach: {
          ...write,
          surfaces: ["http"],
          on: "item",
          effect: "destructive",
          summary: "Take a photo off its day; the file stays and the journal keeps the fact",
          input: PhotoDetach,
          output: PhotoRef,
          errors: photoErrors,
          examples: [],
        },
      },
    },
  },
});
