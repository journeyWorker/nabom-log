/**
 * The two emotions of 또뚱이 #81 and the deleting of an emotion a person added (`.canon/changes/emotion-more-2/brief.md`,
 * D129, D130): every account has the two after everything it had before them; an emotion the person added leaves the
 * list for good and the days given it keep it, and the server keeps that so.
 */
import { CONTRACT_VERSION, MIN_CLIENT_CONTRACT } from "@nabom/contract";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { exported, restored } from "./data-support.ts";
import { monthOf } from "./insight-support.ts";
import {
  daysOf,
  emotionId,
  emotionsOf,
  expectFoldIsProjection,
  mood,
  PAST,
  type Person,
} from "./record-support.ts";
import { as, person, TODAY } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const builtin = (n: number): string => `emo_00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const [PROUD, FLUTTER, TIRED, GOOD, SOSO] = [1, 6, 7, 15, 16].map(builtin) as [
  string,
  string,
  string,
  string,
  string,
];
const EIGHT = ["뿌듯함", "행복해", "평온함", "여유로움", "열정가득", "설렘", "피곤함", "속상함"];
const SIX = ["즐거움", "화남", "우울함", "생각많음", "무념무상", "불안함"];
const TWO = ["기분좋음", "그럭저럭괜찮음"];
const DEFAULTS = [...EIGHT, ...SIX, ...TWO, "무기력", "답답함"];

/** An emotion row as the server wrote it before the two came: such an account has these rows and no journal of the two. */
const storedBefore = (
  p: Person,
  row: { id: string; name: string; emoji: string; order: number; hidden?: boolean; face?: string },
) =>
  api.db
    .prepare(
      "INSERT INTO moods (owner, id, name, emoji, position, hidden, face) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(p.id, row.id, row.name, row.emoji, row.order, row.hidden ? 1 : 0, row.face ?? "builtin")
    .run();

const add = async (p: Person, name: string, emoji: string) => {
  const id = emotionId();
  const made = await as(api, p.cookie).write("POST", "/v1/emotions", {
    id,
    name,
    emoji,
    today: TODAY,
  });
  expect(made.status).toBe(200);
  return id;
};

const remove = (p: Person, id: string) =>
  as(api, p.cookie).write("DELETE", `/v1/emotions/${id}`, { today: TODAY });

/** The list as 감정 관리 draws it: the ones not deleted, first to last. */
const listed = async (p: Person) =>
  (await emotionsOf(api, p))
    .filter((each) => each.deleted !== true)
    .toSorted((a, b) => a.order - b.order)
    .map((each) => ({ name: each.name, order: each.order, hidden: each.hidden }));

describe("emotion-more-2 F1: the two remain in their places", () => {
  test("record.emotions.22: 기분좋음 is fifteenth, 그럭저럭괜찮음 sixteenth, and 기분좋음 becomes the day's mood", async () => {
    const p = await person(api, boss, "e2a");
    const list = (await emotionsOf(api, p)).toSorted((a, b) => a.order - b.order);
    expect(list.map((each) => each.name)).toEqual(DEFAULTS);
    expect(list.map((each) => each.order)).toEqual(DEFAULTS.map((_, i) => i + 1));
    expect(list[14]).toEqual({
      id: GOOD,
      name: "기분좋음",
      emoji: "😊",
      order: 15,
      hidden: false,
      face: "builtin",
    });
    expect(list[15]).toMatchObject({ id: SOSO, name: "그럭저럭괜찮음", face: "builtin" });
    const chosen = await mood(api, p, TODAY, GOOD);
    expect(chosen.status).toBe(200);
    expect(await daysOf(api, p)).toEqual([{ day: TODAY, mood: GOOD }]);
    await expectFoldIsProjection(api, p);
  });
});

describe("emotion-more-2 F2: an account from before the two", () => {
  test("record.emotions.25: the order, the hidden 피곤함 and the name 뿌듯 stay; after 산책 and 카페 the two are seventeenth and eighteenth, after 몽글몽글 sixteenth and seventeenth", async () => {
    const kept = await person(api, boss, "e2b");
    for (const [index, id] of [FLUTTER, PROUD, TIRED].entries())
      await storedBefore(kept, {
        id,
        name: id === PROUD ? "뿌듯" : id === FLUTTER ? "설렘" : "피곤함",
        emoji: "🙂",
        order: index + 1,
        hidden: id === TIRED,
      });
    const names = (await listed(kept)).map((each) => each.name);
    expect(names.slice(0, 3)).toEqual(["설렘", "뿌듯", "피곤함"]);
    expect(names.slice(-4, -2)).toEqual(TWO);
    expect((await listed(kept)).find((each) => each.name === "피곤함")?.hidden).toBe(true);
    expect((await mood(api, kept, TODAY, TIRED)).status).toBe(409);

    // added before the six of #79: 산책 9 and 카페 10, the six 11 to 16
    const early = await person(api, boss, "e2c");
    await storedBefore(early, {
      id: emotionId(),
      name: "산책",
      emoji: "🚶",
      order: 9,
      face: "emoji",
    });
    await storedBefore(early, {
      id: emotionId(),
      name: "카페",
      emoji: "☕",
      order: 10,
      face: "emoji",
    });
    expect(await listed(early)).toEqual(
      [...EIGHT, "산책", "카페", ...DEFAULTS.slice(8)].map((name, index) => ({
        name,
        order: index + 1,
        hidden: false,
      })),
    );

    // added after the six: 몽글몽글 at 15, where the two would stand in an account with none
    const late = await person(api, boss, "e2d");
    await storedBefore(late, {
      id: emotionId(),
      name: "몽글몽글",
      emoji: "🫧",
      order: 15,
      face: "emoji",
    });
    expect(await listed(late)).toEqual(
      [...EIGHT, ...SIX, "몽글몽글", ...DEFAULTS.slice(14)].map((name, index) => ({
        name,
        order: index + 1,
        hidden: false,
      })),
    );
    const next = await add(late, "고마움", "🙏");
    expect((await emotionsOf(api, late)).find((each) => each.id === next)?.order).toBe(20);
  });

  test("record.emotions.26: an account that had added its own 기분좋음 has two, and either can be chosen", async () => {
    const p = await person(api, boss, "e2e");
    const own = emotionId();
    await storedBefore(p, { id: own, name: "기분좋음", emoji: "😆", order: 15, face: "emoji" });
    const list = await emotionsOf(api, p);
    expect(list.filter((each) => each.name === "기분좋음").map((each) => each.id)).toEqual(
      expect.arrayContaining([own, GOOD]),
    );
    expect((await mood(api, p, PAST, own)).status).toBe(200);
    expect((await mood(api, p, TODAY, GOOD)).status).toBe(200);
  });
});

test("record.emotions.45: a same-named custom emotion wins, and deleting it never moves the day's mood", async () => {
  const p = await person(api, boss, "e2collision");
  const own = await add(p, "무기력", "🫧");
  const listless = builtin(17);
  expect((await mood(api, p, PAST, own)).status).toBe(200);
  expect((await mood(api, p, TODAY, listless)).status).toBe(409);
  expect(await daysOf(api, p)).toEqual([{ day: PAST, mood: own }]);
  expect((await remove(p, own)).status).toBe(200);
  expect((await mood(api, p, TODAY, listless)).status).toBe(200);
  expect((await daysOf(api, p)).find((day) => day.day === PAST)?.mood).toBe(own);
  expect((await emotionsOf(api, p)).find((each) => each.id === own)).toMatchObject({
    name: "무기력",
    emoji: "🫧",
    deleted: true,
  });
  await expectFoldIsProjection(api, p);
});

test("record.emotions.45: a hidden same-named emotion keeps the old day but does not block the built-in", async () => {
  const p = await person(api, boss, "e2hidden");
  const own = await add(p, "답답함", "😤");
  expect((await mood(api, p, PAST, own)).status).toBe(200);
  expect(
    (await as(api, p.cookie).write("POST", `/v1/emotions/${own}/hide`, { today: TODAY })).status,
  ).toBe(200);
  const edited = await as(api, p.cookie).write("PATCH", `/v1/emotions/${builtin(18)}`, {
    emoji: "🫠",
    today: TODAY,
  });
  expect(edited.body.data).toMatchObject({ face: "emoji", name: "답답함" });
  expect((await mood(api, p, TODAY, builtin(18))).status).toBe(200);
  expect((await daysOf(api, p)).find((day) => day.day === PAST)?.mood).toBe(own);
  expect((await emotionsOf(api, p)).find((each) => each.id === own)).toMatchObject({
    hidden: true,
    emoji: "😤",
  });
  await expectFoldIsProjection(api, p);
});

describe("emotion-more-2 F3: the two are changed like any other", () => {
  test("record.emotions.27: 그럭저럭괜찮음 is hidden and shown, renamed 그럭저럭 on its day too, and a name of nine is not saved", async () => {
    const p = await person(api, boss, "e2f");
    await mood(api, p, PAST, SOSO);
    await as(api, p.cookie).write("POST", `/v1/emotions/${SOSO}/hide`, { today: TODAY });
    expect((await mood(api, p, TODAY, SOSO)).status).toBe(409);
    await as(api, p.cookie).write("POST", `/v1/emotions/${SOSO}/show`, { today: TODAY });
    expect((await mood(api, p, TODAY, SOSO)).status).toBe(200);
    const renamed = await as(api, p.cookie).write("PATCH", `/v1/emotions/${SOSO}`, {
      name: "그럭저럭",
      today: TODAY,
    });
    expect(renamed.body.data).toMatchObject({ id: SOSO, name: "그럭저럭", face: "builtin" });
    expect(await daysOf(api, p)).toContainEqual({ day: PAST, mood: SOSO });
    const nine = await as(api, p.cookie).write("PATCH", `/v1/emotions/${GOOD}`, {
      name: "아홉글자이름입니다만",
      today: TODAY,
    });
    expect(nine.status).toBe(400);
    expect((await emotionsOf(api, p)).find((each) => each.id === GOOD)?.name).toBe("기분좋음");
    await expectFoldIsProjection(api, p);
  });
});

describe("emotion-more-2 F4: an emotion the person added is deleted", () => {
  test("record.emotions.28: a deleted emotion is read with its mark, is chosen, named, hidden or shown no more, and deleting it again changes nothing", async () => {
    const p = await person(api, boss, "e2g");
    const soft = await add(p, "몽글몽글", "🫧");
    await mood(api, p, PAST, soft);
    const gone = await remove(p, soft);
    expect(gone.status).toBe(200);
    expect(gone.body.data).toEqual({
      id: soft,
      name: "몽글몽글",
      emoji: "🫧",
      order: 19,
      hidden: false,
      face: "emoji",
      deleted: true,
    });
    // the list still reads it, for the days given it; 감정 관리 draws it no more
    expect((await emotionsOf(api, p)).find((each) => each.id === soft)?.deleted).toBe(true);
    expect((await listed(p)).map((each) => each.name)).toEqual(DEFAULTS);
    expect(await daysOf(api, p)).toEqual([{ day: PAST, mood: soft }]);
    // nothing more is done with it
    const chosen = await mood(api, p, TODAY, soft);
    expect(chosen.status).toBe(404);
    expect(chosen.body.error).toMatchObject({ code: "EMOTION_NOT_FOUND" });
    for (const refused of [
      await as(api, p.cookie).write("PATCH", `/v1/emotions/${soft}`, {
        name: "몽글",
        today: TODAY,
      }),
      await as(api, p.cookie).write("POST", `/v1/emotions/${soft}/hide`, { today: TODAY }),
      await as(api, p.cookie).write("POST", `/v1/emotions/${soft}/show`, { today: TODAY }),
    ])
      expect(refused.body.error).toMatchObject({ code: "EMOTION_NOT_FOUND" });
    // the day that holds it still holds it, and choosing it there again is no change
    expect((await mood(api, p, PAST, soft)).status).toBe(200);
    const again = await remove(p, soft);
    expect(again.status).toBe(200);
    expect(again.body.data).toMatchObject({ id: soft, deleted: true, name: "몽글몽글" });
    await expectFoldIsProjection(api, p);
  });

  test("record.emotions.29: an emotion the app gives is not deleted, and a hidden one the person added is", async () => {
    const p = await person(api, boss, "e2h");
    for (const id of [FLUTTER, GOOD]) {
      const refused = await remove(p, id);
      expect(refused.status).toBe(409);
      expect(refused.body.error).toMatchObject({ code: "EMOTION_CONFLICT" });
    }
    expect((await listed(p)).map((each) => each.name)).toEqual(DEFAULTS);
    const hidden = await add(p, "산책", "🚶");
    await as(api, p.cookie).write("POST", `/v1/emotions/${hidden}/hide`, { today: TODAY });
    expect((await remove(p, hidden)).status).toBe(200);
    expect((await listed(p)).some((each) => each.name === "산책")).toBe(false);
    await expectFoldIsProjection(api, p);
  });

  test("record.emotions.30: deleting 산책 leaves 카페, the six and the two where they stood, and a 산책 added again is a new one at the end", async () => {
    const p = await person(api, boss, "e2i");
    const walk = emotionId();
    const cafe = emotionId();
    await storedBefore(p, { id: walk, name: "산책", emoji: "🚶", order: 9, face: "emoji" });
    await storedBefore(p, { id: cafe, name: "카페", emoji: "☕", order: 10, face: "emoji" });
    await mood(api, p, PAST, walk);
    const before = (await listed(p)).filter((each) => each.name !== "산책");
    expect((await remove(p, walk)).status).toBe(200);
    expect(await listed(p)).toEqual(before);
    const again = await add(p, "산책", "🚶");
    const after = await listed(p);
    expect(after.map((each) => each.name)).toEqual([
      ...EIGHT,
      "카페",
      ...DEFAULTS.slice(8),
      "산책",
    ]);
    expect(new Set((await emotionsOf(api, p)).map((each) => each.order)).size).toBe(21);
    expect(again).not.toBe(walk);
    // the rows were written as an old account has them, with no journal, so the fold is not compared here (record.emotions.26 folds such a journal)
    expect(await daysOf(api, p)).toEqual([{ day: PAST, mood: walk }]);
  });
});

describe("emotion-more-2 F5: the days given a deleted emotion", () => {
  test("record.emotions.33: the days keep 몽글몽글, the month counts its three days, and a file exported after it was deleted restores it deleted", async () => {
    const source = await person(api, boss, "e2j");
    const soft = await add(source, "몽글몽글", "🫧");
    for (const day of ["2026-11-02", "2026-11-03", "2026-11-04"])
      await mood(api, source, day, soft);
    expect((await remove(source, soft)).status).toBe(200);
    expect((await daysOf(api, source)).map((each) => each.mood)).toEqual([soft, soft, soft]);
    const month = await monthOf(api, source, "2026-11", ["moods"]);
    expect(month.moods).toContainEqual({ emotionId: soft, days: 3 });
    expect(month.topMood).toBe(soft);

    const file = (await exported(api, source)).text;
    expect(file).toContain("record/EmotionDeleted");
    const target = await person(api, boss, "e2k");
    const done = await restored(api, target, file);
    expect(done.applied).toBeTruthy();
    expect((await daysOf(api, target)).map((each) => each.mood)).toEqual([soft, soft, soft]);
    expect((await emotionsOf(api, target)).find((each) => each.id === soft)).toMatchObject({
      name: "몽글몽글",
      emoji: "🫧",
      deleted: true,
    });
    expect((await listed(target)).map((each) => each.name)).toEqual(DEFAULTS);
    await expectFoldIsProjection(api, target);
  });
});

describe("emotion-more-2 F6: a copy that does not know of the deleting", () => {
  test("record.emotions.36: a mood a copy chose before 몽글몽글 was deleted, sent after, is refused as an emotion not on the list", async () => {
    const p = await person(api, boss, "e2l");
    const soft = await add(p, "몽글몽글", "🫧");
    await remove(p, soft);
    const late = await mood(api, p, "2026-11-21", soft);
    expect(late.status).toBe(404);
    expect(late.body.error).toMatchObject({ code: "EMOTION_NOT_FOUND", retryable: false });
    expect(await daysOf(api, p)).toEqual([]);
  });

  test("record.emotions.37: an app of contract 12 is told to update, and one of 13 reads the list with its deleted emotions", async () => {
    expect(CONTRACT_VERSION).toBe(13);
    expect(MIN_CLIENT_CONTRACT).toBe(13);
    const p = await person(api, boss, "e2m");
    const soft = await add(p, "몽글몽글", "🫧");
    await remove(p, soft);
    const old = await as(api, p.cookie, { "nabom-contract": "12" }).get("/v1/emotions");
    expect(old.status).toBe(422);
    expect(old.body.error).toMatchObject({ code: "CLIENT_UNSUPPORTED", retryable: false });
    const current = await as(api, p.cookie, { "nabom-contract": "13" }).get("/v1/emotions");
    expect(current.status).toBe(200);
    expect(current.body.data.items.find((each: { id: string }) => each.id === soft)).toMatchObject({
      deleted: true,
    });
  });
});
