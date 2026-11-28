import { Schema } from "effect";

/** The fields of the form of an emotion (`page:moods:<emotion id>`, `page:moods:new` for one being added). */
export const EmotionFields = Schema.Struct({ name: Schema.String, emoji: Schema.String });
