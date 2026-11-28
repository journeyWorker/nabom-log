import { idSchema } from "@nabom/kernel";
import { Schema } from "effect";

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

/** `builtin`: the face of the emotion is the one drawn for it; `emoji`: the person gave it an emoji. */
export const EmotionFace = Schema.Literals(["builtin", "emoji"]);
export type EmotionFace = typeof EmotionFace.Type;
