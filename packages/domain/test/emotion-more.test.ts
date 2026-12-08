import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_EMOTIONS, type EmotionState, emotionsOf, replayRecord } from "../src/index.ts";

const builtin = (n: number): EmotionState => {
  const found = DEFAULT_EMOTIONS[n - 1];
  if (found === undefined) throw new Error(`there is no emotion ${n} to start with`);
  return found;
};
const WALK = "emo_0193a000-0000-7000-8000-000000000001";
const CAFE = "emo_0193a000-0000-7000-8000-000000000002";

const fact = (type: string, subjectKind: string, subjectId: string, data: unknown) => ({
  type,
  subjectKind,
  subjectId,
  occurredAt: "2026-11-20",
  cause: undefined,
  payload: JSON.stringify(data),
});

describe("emotion-more F2: a record from before the six, folded again", () => {
  test("record.emotions.07: folding a journal from before the six gives the emotions its stored rows give, the six after 산책 and 카페", () => {
    const order = [6, 1, 2, 3, 4, 5, 7, 8].map((n) => builtin(n).id);
    // the journal as the server wrote it before the six came: 산책 added after the eight, 설렘 moved to the top, 카페
    // added after 산책, 피곤함 hidden
    const journal = [
      fact("record/EmotionAdded", "emotion", WALK, { name: "산책", emoji: "🚶", order: 9 }),
      fact("record/EmotionsReordered", "emotion-order", "emotions", { order: [...order, WALK] }),
      fact("record/EmotionAdded", "emotion", CAFE, { name: "카페", emoji: "☕", order: 10 }),
      fact("record/EmotionHidden", "emotion", builtin(7).id, {}),
    ];
    const folded = replayRecord(journal);
    if (Result.isFailure(folded)) throw new Error(folded.failure);
    // the rows that journal left: every emotion that came to differ from its start, and 속상함 that never did
    const rows: Array<EmotionState> = [
      ...[6, 1, 2, 3, 4, 5].map((n, index) => ({ ...builtin(n), order: index + 1 })),
      { ...builtin(7), hidden: true },
      { id: WALK, name: "산책", emoji: "🚶", order: 9, hidden: false, face: "emoji" },
      { id: CAFE, name: "카페", emoji: "☕", order: 10, hidden: false, face: "emoji" },
    ];
    const byId = (map: ReadonlyMap<string, EmotionState>) =>
      [...map.values()].toSorted((a, b) => (a.id < b.id ? -1 : 1));
    expect(byId(folded.success.emotions)).toEqual(byId(emotionsOf(rows)));
    expect(
      [...folded.success.emotions.values()]
        .toSorted((a, b) => a.order - b.order)
        .map((each) => `${each.order} ${each.name}`),
    ).toEqual([
      "1 설렘",
      "2 뿌듯함",
      "3 행복해",
      "4 평온함",
      "5 여유로움",
      "6 열정가득",
      "7 피곤함",
      "8 속상함",
      "9 산책",
      "10 카페",
      "11 즐거움",
      "12 화남",
      "13 우울함",
      "14 생각많음",
      "15 무념무상",
      "16 불안함",
      "17 기분좋음",
      "18 그럭저럭괜찮음",
      "19 무기력",
      "20 답답함",
    ]);
  });
});
