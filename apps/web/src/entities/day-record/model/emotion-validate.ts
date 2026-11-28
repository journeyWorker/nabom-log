import { EMOTION_NAME_MAX } from "@nabom/domain";
import { m, type Say } from "~/shared/i18n/index.ts";

const graphemes = new Intl.Segmenter();

export interface EmotionDraft {
  readonly name: string;
  readonly emoji: string;
}

export interface EmotionErrors {
  readonly name?: Say;
  readonly emoji?: Say;
}

/**
 * Whether an emotion may be saved, by the rule the server holds it to (`EmotionName`, `Emoji`): a name of one to
 * eight characters once the blanks around it are gone, and one emoji, which is one grapheme (a flag or a family is one).
 */
export const emotionErrors = ({ name, emoji }: EmotionDraft): EmotionErrors => {
  const trimmed = name.trim();
  const face = emoji.trim();
  return {
    ...(trimmed === ""
      ? { name: m.record_name_blank }
      : trimmed.length > EMOTION_NAME_MAX
        ? { name: m.record_name_too_long }
        : {}),
    ...([...graphemes.segment(face)].length === 1 ? {} : { emoji: m.record_emoji_one }),
  };
};
