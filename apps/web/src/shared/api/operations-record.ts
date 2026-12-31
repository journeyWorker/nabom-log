/**
 * The operations of the `record` plugin the web sends: what a day holds (the mood, the line, the diary, the photos)
 * and the person's emotion list. The inputs are the types of the contract's own Schemas (`import type`), the answers of
 * the reads are checked with its output Schemas; the path and the body follow its routes (ADR 0003), and
 * `test/operations.test.ts` holds each to them.
 * The bytes of a photo are not an operation of the contract: `photosUpload` and `photoFileUrl` name its two routes.
 */
import { DayRecord, DaySummary, Emotion, Photo } from "@nabom/contract";
import type {
  DiaryWrite,
  EmotionChange,
  EmotionRef,
  LineWrite,
  MemoWrite,
  MoodChoice,
  MoodClear,
  NewEmotion,
  PhotoAttach,
  PhotoDetach,
  ReorderEmotions,
} from "@nabom/contract";
import {
  asText,
  pageOf,
  read,
  write,
  type ListInput,
  type Members,
  type Page,
} from "./operation.ts";

type Input<Schema extends { readonly Type: unknown }> = Schema["Type"];

export const daysList = read<ListInput, Page<DaySummary>>(
  "days.list",
  "QUERY",
  () => "/v1/days",
  pageOf(DaySummary),
);
export const daysGet = read<{ readonly id: string }, DayRecord>(
  "days.get",
  "GET",
  (input) => `/v1/days/${asText(input.id)}`,
  DayRecord,
);
export const emotionsList = read<ListInput, Page<Emotion>>(
  "emotions.list",
  "QUERY",
  () => "/v1/emotions",
  pageOf(Emotion),
);
export const photosList = read<ListInput, Page<Photo>>(
  "photos.list",
  "QUERY",
  () => "/v1/photos",
  pageOf(Photo),
);

type ById = Members<{ readonly id: string }>;
const day = (input: ById): string => `/v1/days/${asText(input.id)}`;
const emotion = (input: ById): string => `/v1/emotions/${asText(input.id)}`;
const photo = (input: ById): string => `/v1/photos/${asText(input.id)}`;

/** The id of a day write is the day itself: the body carries the rest. */
export const RECORD_WRITES = {
  "days.mood": write<Input<typeof MoodChoice>>(
    "days.mood",
    "POST",
    (input) => `${day(input)}/mood`,
    ({ emotionId, today }) => ({ emotionId, today }),
  ),
  "days.clear-mood": write<Input<typeof MoodClear>>(
    "days.clear-mood",
    "POST",
    (input) => `${day(input)}/clear-mood`,
    ({ today }) => ({ today }),
  ),
  "days.line": write<Input<typeof LineWrite>>(
    "days.line",
    "POST",
    (input) => `${day(input)}/line`,
    ({ text, today }) => ({ text, today }),
  ),
  "days.diary": write<Input<typeof DiaryWrite>>(
    "days.diary",
    "POST",
    (input) => `${day(input)}/diary`,
    ({ text, today }) => ({ text, today }),
  ),
  "days.memo": write<Input<typeof MemoWrite>>(
    "days.memo",
    "POST",
    (input) => `${day(input)}/memo`,
    ({ text, today }) => ({ text, today }),
  ),
  "emotions.create": write<Input<typeof NewEmotion>>(
    "emotions.create",
    "POST",
    () => "/v1/emotions",
    (input) => input,
  ),
  "emotions.update": write<Input<typeof EmotionChange>>(
    "emotions.update",
    "PATCH",
    emotion,
    ({ name, emoji, today }) => ({ name, emoji, today }),
  ),
  "emotions.hide": write<Input<typeof EmotionRef>>(
    "emotions.hide",
    "POST",
    (input) => `${emotion(input)}/hide`,
    ({ today }) => ({ today }),
  ),
  "emotions.show": write<Input<typeof EmotionRef>>(
    "emotions.show",
    "POST",
    (input) => `${emotion(input)}/show`,
    ({ today }) => ({ today }),
  ),
  "emotions.delete": write<Input<typeof EmotionRef>>(
    "emotions.delete",
    "DELETE",
    emotion,
    ({ today }) => ({ today }),
  ),
  "emotions.reorder": write<Input<typeof ReorderEmotions>>(
    "emotions.reorder",
    "POST",
    () => "/v1/emotions/reorder",
    ({ order, today }) => ({ order, today }),
  ),
  "photos.attach": write<Input<typeof PhotoAttach>>(
    "photos.attach",
    "POST",
    (input) => `${photo(input)}/attach`,
    ({ day: on, today, order }) => ({
      day: on,
      today,
      ...(order === undefined ? {} : { order }),
    }),
  ),
  "photos.detach": write<Input<typeof PhotoDetach>>(
    "photos.detach",
    "POST",
    (input) => `${photo(input)}/detach`,
    ({ today }) => ({ today }),
  ),
} as const;

/** `POST /v1/photos` (multipart: `id`, `image`, `thumbnail`, their SHA-256): the files, which no port of the contract carries. */
export const PHOTO_UPLOAD_PATH = "/v1/photos";

export type PhotoVariant = "image" | "thumbnail";

/** `GET /v1/photos/{id}/image|thumbnail`: the file to its owner, by the session cookie. */
export const photoFileUrl = (id: string, variant: PhotoVariant): string =>
  `/v1/photos/${id}/${variant}`;
