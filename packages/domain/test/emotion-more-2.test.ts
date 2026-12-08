import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_EMOTIONS, type EmotionState, emotionsOf, replayRecord } from "../src/index.ts";

const builtin = (n: number): EmotionState => {
  const found = DEFAULT_EMOTIONS[n - 1];
  if (found === undefined) throw new Error(`there is no emotion ${n} to start with`);
  return found;
};
const OWN_GOOD = "emo_0193a000-0000-7000-8000-000000000011";
const SOFT = "emo_0193a000-0000-7000-8000-000000000012";

const fact = (type: string, subjectKind: string, subjectId: string, data: unknown) => ({
  type,
  subjectKind,
  subjectId,
  occurredAt: "2026-12-01",
  cause: undefined,
  payload: JSON.stringify(data),
});

const byId = (map: ReadonlyMap<string, EmotionState>) =>
  [...map.values()].toSorted((a, b) => (a.id < b.id ? -1 : 1));

describe("emotion-more-2 F2: a record from before the two, folded again", () => {
  test("record.emotions.26: a journal from before the two (its own 기분좋음 and a 몽글몽글 deleted since) folds to what its stored rows give, the two after them", () => {
    // the journal as the server wrote it after the six and before the two: the person's own 기분좋음 at 15, 몽글몽글 at
    // 16, and 몽글몽글 deleted
    const journal = [
      fact("record/EmotionAdded", "emotion", OWN_GOOD, {
        name: "기분좋음",
        emoji: "😆",
        order: 15,
      }),
      fact("record/EmotionAdded", "emotion", SOFT, { name: "몽글몽글", emoji: "🫧", order: 16 }),
      fact("record/EmotionDeleted", "emotion", SOFT, {}),
    ];
    const folded = replayRecord(journal);
    if (Result.isFailure(folded)) throw new Error(folded.failure);
    const rows: Array<EmotionState> = [
      { id: OWN_GOOD, name: "기분좋음", emoji: "😆", order: 15, hidden: false, face: "emoji" },
      {
        id: SOFT,
        name: "몽글몽글",
        emoji: "🫧",
        order: 16,
        hidden: false,
        face: "emoji",
        deleted: true,
      },
    ];
    expect(byId(folded.success.emotions)).toEqual(byId(emotionsOf(rows)));
    const order = [...folded.success.emotions.values()]
      .toSorted((a, b) => a.order - b.order)
      .map((each) => `${each.order} ${each.name}${each.deleted === true ? " (deleted)" : ""}`);
    expect(order.slice(13)).toEqual([
      "14 불안함",
      "15 기분좋음",
      "16 몽글몽글 (deleted)",
      "17 기분좋음",
      "18 그럭저럭괜찮음",
      "19 무기력",
      "20 답답함",
    ]);
    expect(folded.success.emotions.get(builtin(15).id)?.order).toBe(17);
  });
});
