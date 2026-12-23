import { EventEnvelope } from "@nabom/kernel";
import { Schema } from "effect";
import { Day } from "../day.ts";
import { Memo } from "../memo.ts";
import { Diary, EmotionId, EmotionName, Emoji, Line } from "./values.ts";

/** The facts of a day's record and of the emotion list (ADR 0004). Every version of a diary or a memo is a whole text: the earlier ones stay in the journal. */
export const MoodSetData = Schema.Struct({ day: Day, emotionId: EmotionId });
export const MoodClearedData = Schema.Struct({ day: Day, emotionId: EmotionId });
export const LineSetData = Schema.Struct({ day: Day, text: Line });
export const LineClearedData = Schema.Struct({ day: Day });
export const DiarySavedData = Schema.Struct({ day: Day, text: Diary });
export const DiaryClearedData = Schema.Struct({ day: Day });
export const MemoSavedData = Schema.Struct({ day: Day, text: Memo });
export const MemoClearedData = Schema.Struct({ day: Day });
export const EmotionAddedData = Schema.Struct({
  name: EmotionName,
  emoji: Emoji,
  order: Schema.Int,
});
export const EmotionRevisedData = Schema.Struct({
  name: Schema.optionalKey(EmotionName),
  emoji: Schema.optionalKey(Emoji),
});
export const EmotionHiddenData = Schema.Struct({});
export const EmotionShownData = Schema.Struct({});
/** A person's own emotion taken off their list for good: its name, emoji and place stay, and so do the days given it. */
export const EmotionDeletedData = Schema.Struct({});
export const EmotionsReorderedData = Schema.Struct({ order: Schema.Array(EmotionId) });
export const PhotoAttachedData = Schema.Struct({ day: Day, order: Schema.Int });
export const PhotoRemovedData = Schema.Struct({ day: Day });

export const MoodSet = EventEnvelope("record/MoodSet", MoodSetData);
export const MoodCleared = EventEnvelope("record/MoodCleared", MoodClearedData);
export const LineSet = EventEnvelope("record/LineSet", LineSetData);
export const LineCleared = EventEnvelope("record/LineCleared", LineClearedData);
export const DiarySaved = EventEnvelope("record/DiarySaved", DiarySavedData);
export const DiaryCleared = EventEnvelope("record/DiaryCleared", DiaryClearedData);
export const MemoSaved = EventEnvelope("record/MemoSaved", MemoSavedData);
export const MemoCleared = EventEnvelope("record/MemoCleared", MemoClearedData);
export const EmotionAdded = EventEnvelope("record/EmotionAdded", EmotionAddedData);
export const EmotionRevised = EventEnvelope("record/EmotionRevised", EmotionRevisedData);
export const EmotionHidden = EventEnvelope("record/EmotionHidden", EmotionHiddenData);
export const EmotionShown = EventEnvelope("record/EmotionShown", EmotionShownData);
export const EmotionDeleted = EventEnvelope("record/EmotionDeleted", EmotionDeletedData);
export const EmotionsReordered = EventEnvelope("record/EmotionsReordered", EmotionsReorderedData);
export const PhotoAttached = EventEnvelope("record/PhotoAttached", PhotoAttachedData);
export const PhotoRemoved = EventEnvelope("record/PhotoRemoved", PhotoRemovedData);

/** The payload Schema of each event type of the record. */
export const RECORD_DATA = {
  "record/MoodSet": MoodSetData,
  "record/MoodCleared": MoodClearedData,
  "record/LineSet": LineSetData,
  "record/LineCleared": LineClearedData,
  "record/DiarySaved": DiarySavedData,
  "record/DiaryCleared": DiaryClearedData,
  "record/MemoSaved": MemoSavedData,
  "record/MemoCleared": MemoClearedData,
  "record/EmotionAdded": EmotionAddedData,
  "record/EmotionRevised": EmotionRevisedData,
  "record/EmotionHidden": EmotionHiddenData,
  "record/EmotionShown": EmotionShownData,
  "record/EmotionDeleted": EmotionDeletedData,
  "record/EmotionsReordered": EmotionsReorderedData,
  "record/PhotoAttached": PhotoAttachedData,
  "record/PhotoRemoved": PhotoRemovedData,
} as const;

export type RecordEventType = keyof typeof RECORD_DATA;
type DataOf = { readonly [K in RecordEventType]: (typeof RECORD_DATA)[K]["Type"] };

export const RECORD_SUBJECTS = ["day", "emotion", "emotion-order", "photo"] as const;
export type RecordSubjectKind = (typeof RECORD_SUBJECTS)[number];

/** An event a decision makes, before the journal gives it an id, a `seq` and a time. */
export type RecordEvent = {
  readonly [K in RecordEventType]: {
    readonly type: K;
    readonly subject: { readonly kind: RecordSubjectKind; readonly id: string };
    readonly occurredAt: string;
    readonly cause?: "change" | "correction";
    readonly data: DataOf[K];
  };
}[RecordEventType];
