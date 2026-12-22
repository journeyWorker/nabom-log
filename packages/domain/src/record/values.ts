import { idSchema } from "@nabom/kernel";
import { Schema } from "effect";
import { KEY_AHEAD_LIMIT_MS } from "../idempotency.ts";

export const EmotionId = idSchema("emo");
export const PhotoId = idSchema("pho");

export const EMOTION_NAME_MAX = 8;
export const LINE_MAX = 100;
export const DIARY_MAX = 10000;

/** One to eight characters; a name of blanks is refused by the rule, which trims first. */
export const EmotionName = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(EMOTION_NAME_MAX),
);

const graphemes = new Intl.Segmenter();

/** One emoji, or any one visible character: the face the person gives an emotion. A grapheme, so a flag or a family is one. */
export const Emoji = Schema.String.check(
  Schema.makeFilter((text: string) => [...graphemes.segment(text)].length === 1 || "one emoji"),
);

/** The line of a day: no line break, up to 100 characters. An empty one clears the line. */
export const Line = Schema.String.check(
  Schema.isMaxLength(LINE_MAX),
  Schema.isPattern(/^[^\r\n]*$/),
);

/** The diary of a day: up to 10000 characters. Blanks only clears it. */
export const Diary = Schema.String.check(Schema.isMaxLength(DIARY_MAX));

/**
 * Where a photo stands on its day: only which of two comes first. A device makes it when the person picks (epoch
 * milliseconds of its clock); a photo put without one gets the day's largest plus one.
 */
export const PhotoOrder = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * How far ahead of the server's clock an order is taken, as far as the key check lets a device's clock be. One past it
 * would stand after every later photo, and one at the end of the safe integers would leave no next one.
 */
export const PHOTO_ORDER_AHEAD_MS = KEY_AHEAD_LIMIT_MS;

/** `builtin`: the face of the emotion is the one drawn for it; `emoji`: the person gave it an emoji. */
export const EmotionFace = Schema.Literals(["builtin", "emoji"]);
export type EmotionFace = typeof EmotionFace.Type;
