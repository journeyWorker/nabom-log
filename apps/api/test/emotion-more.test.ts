/**
 * The six emotions that came after the first eight (또뚱이 #79, `.canon/changes/emotion-more/brief.md`): every account
 * has them, after everything it had before them, and they are changed like any other.
 */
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
const [PROUD, HAPPY, CALM, EASY, PASSION, FLUTTER, TIRED, UPSET] = [1, 2, 3, 4, 5, 6, 7, 8].map(
  builtin,
) as [string, string, string, string, string, string, string, string];
const [JOY, ANGRY, GLOOMY, THOUGHTFUL, BLANK, ANXIOUS] = [9, 10, 11, 12, 13, 14].map(builtin) as [
  string,
  string,
  string,
  string,
  string,
  string,
];
const EIGHT = ["뿌듯함", "행복해", "평온함", "여유로움", "열정가득", "설렘", "피곤함", "속상함"];
const SIX = ["즐거움", "화남", "우울함", "생각많음", "무념무상", "불안함"];
/** The six and, after them, the two of #81 (D129): every emotion that came after the eight. */
const LATER = [...SIX, "기분좋음", "그럭저럭괜찮음"];

/**
 * An emotion row as the server wrote it before the six came: an account that changed or added emotions then has only
 * these rows, and no journal of the six.
 */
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

const listed = async (p: Person) =>
  (await emotionsOf(api, p))
    .toSorted((a, b) => a.order - b.order)
    .map((each) => ({ name: each.name, order: each.order, hidden: each.hidden }));

describe("emotion-more F1: fourteen to choose from", () => {
  test("record.emotions.01: an account that never added an emotion has fourteen, 즐거움 ninth, and 즐거움 becomes the day's mood", async () => {
    const p = await person(api, boss, "em1");
    const list = (await emotionsOf(api, p)).toSorted((a, b) => a.order - b.order);
    expect(list.map((each) => each.name)).toEqual([...EIGHT, ...LATER]);
    expect(list.map((each) => each.order)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(list[8]).toMatchObject({ id: JOY, name: "즐거움", face: "builtin", hidden: false });
    expect(list.every((each) => each.face === "builtin")).toBe(true);
    const chosen = await mood(api, p, TODAY, JOY);
    expect(chosen.status).toBe(200);
    expect(chosen.body.data).toEqual({ day: TODAY, mood: JOY });
    expect(await daysOf(api, p)).toEqual([{ day: TODAY, mood: JOY }]);
    await expectFoldIsProjection(api, p);
  });
});

describe("emotion-more F2: an account from before the six", () => {
  test("record.emotions.05: the order, the hidden 피곤함 and the name 뿌듯 stay, and the six come after them all", async () => {
    const p = await person(api, boss, "em5");
    // 설렘 was moved to the top, 뿌듯함 renamed 뿌듯 and 피곤함 hidden; 속상함 kept its place and has no row
    const before = [FLUTTER, PROUD, HAPPY, CALM, EASY, PASSION, TIRED];
    for (const [index, id] of before.entries())
      await storedBefore(p, {
        id,
        name: id === PROUD ? "뿌듯" : (EIGHT[Number(id.slice(-2)) - 1] ?? ""),
        emoji: "🙂",
        order: index + 1,
        hidden: id === TIRED,
      });
    expect(await listed(p)).toEqual(
      [
        "설렘",
        "뿌듯",
        "행복해",
        "평온함",
        "여유로움",
        "열정가득",
        "피곤함",
        "속상함",
        ...LATER,
      ].map((name, index) => ({ name, order: index + 1, hidden: name === "피곤함" })),
    );
    // the hidden one is still not one to choose, and one of the six is
    expect((await mood(api, p, TODAY, TIRED)).status).toBe(409);
    expect((await mood(api, p, TODAY, ANXIOUS)).status).toBe(200);
  });

  test("record.emotions.06: after 산책 and 카페 (9 and 10) the six are eleventh to sixteenth, and one added now comes after them", async () => {
    const p = await person(api, boss, "em6");
    const walk = emotionId();
    const cafe = emotionId();
    await storedBefore(p, { id: walk, name: "산책", emoji: "🚶", order: 9, face: "emoji" });
    await storedBefore(p, { id: cafe, name: "카페", emoji: "☕", order: 10, face: "emoji" });
    const expected = [...EIGHT, "산책", "카페", ...LATER];
    expect(await listed(p)).toEqual(
      expected.map((name, index) => ({ name, order: index + 1, hidden: false })),
    );
    const thanks = emotionId();
    const made = await as(api, p.cookie).write("POST", "/v1/emotions", {
      id: thanks,
      name: "고마움",
      emoji: "🙏",
      today: TODAY,
    });
    expect(made.body.data).toMatchObject({ id: thanks, order: 19 });
    const after = await listed(p);
    expect(after.map((each) => each.name)).toEqual([...expected, "고마움"]);
    expect(new Set(after.map((each) => each.order)).size).toBe(after.length);
  });

  test("record.emotions.08: an account that had added its own 화남 has two 화남, and either can be chosen", async () => {
    const p = await person(api, boss, "em8");
    const own = emotionId();
    await storedBefore(p, { id: own, name: "화남", emoji: "😡", order: 9, face: "emoji" });
    const list = await emotionsOf(api, p);
    expect(list.filter((each) => each.name === "화남").map((each) => each.id)).toEqual(
      expect.arrayContaining([own, ANGRY]),
    );
    expect(list).toHaveLength(17);
    expect((await mood(api, p, PAST, own)).status).toBe(200);
    expect((await mood(api, p, TODAY, ANGRY)).status).toBe(200);
    expect(await daysOf(api, p)).toEqual([
      { day: PAST, mood: own },
      { day: TODAY, mood: ANGRY },
    ]);
  });

  test("record.emotions.09: a file exported before the six is restored whole, its 산책 before the six", async () => {
    const source = await person(api, boss, "em9a");
    const walk = emotionId();
    await as(api, source.cookie).write("POST", "/v1/emotions", {
      id: walk,
      name: "산책",
      emoji: "🚶",
      today: TODAY,
    });
    await mood(api, source, PAST, walk);
    await mood(api, source, TODAY, UPSET);
    // the file as it was written before the six: 산책 was added at the place after the eight
    const file = JSON.parse((await exported(api, source)).text);
    for (const event of file.events)
      if (event.type === "record/EmotionAdded" && event.subject === `emotion/${walk}`)
        event.data.order = 9;
    const target = await person(api, boss, "em9b");
    const done = await restored(api, target, JSON.stringify(file));
    expect(done.applied).toBeTruthy();
    expect(await daysOf(api, target)).toEqual([
      { day: PAST, mood: walk },
      { day: TODAY, mood: UPSET },
    ]);
    expect((await listed(target)).map((each) => each.name)).toEqual([...EIGHT, "산책", ...LATER]);
    await expectFoldIsProjection(api, target);
  });
});

describe("emotion-more F3: the six are changed like any other", () => {
  test("record.emotions.10: 불안함 hidden leaves the choice and comes back, 무념무상 renamed 무념 is 무념 on its day, and a name of nine is not saved", async () => {
    const p = await person(api, boss, "em10");
    await mood(api, p, PAST, BLANK);
    await as(api, p.cookie).write("POST", `/v1/emotions/${ANXIOUS}/hide`, { today: TODAY });
    expect((await mood(api, p, TODAY, ANXIOUS)).status).toBe(409);
    await as(api, p.cookie).write("POST", `/v1/emotions/${ANXIOUS}/show`, { today: TODAY });
    expect((await mood(api, p, TODAY, ANXIOUS)).status).toBe(200);
    const renamed = await as(api, p.cookie).write("PATCH", `/v1/emotions/${BLANK}`, {
      name: "무념",
      today: TODAY,
    });
    expect(renamed.body.data).toMatchObject({ id: BLANK, name: "무념", face: "builtin" });
    expect(await daysOf(api, p)).toContainEqual({ day: PAST, mood: BLANK });
    expect((await emotionsOf(api, p)).find((each) => each.id === BLANK)?.name).toBe("무념");
    const nine = await as(api, p.cookie).write("PATCH", `/v1/emotions/${GLOOMY}`, {
      name: "아홉글자이름입니다만",
      today: TODAY,
    });
    expect(nine.status).toBe(400);
    expect((await emotionsOf(api, p)).find((each) => each.id === GLOOMY)?.name).toBe("우울함");
    await expectFoldIsProjection(api, p);
  });

  test("record.emotions.12: an order sent by a copy that knows only the eight puts 설렘 first and leaves the six at the end; an order that names one twice is refused", async () => {
    const p = await person(api, boss, "em12");
    const old = [FLUTTER, PROUD, HAPPY, CALM, EASY, PASSION, TIRED, UPSET];
    const moved = await as(api, p.cookie).write("POST", "/v1/emotions/reorder", {
      order: old,
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.data.order).toEqual([
      ...old,
      JOY,
      ANGRY,
      GLOOMY,
      THOUGHTFUL,
      BLANK,
      ANXIOUS,
      builtin(15),
      builtin(16),
    ]);
    expect((await listed(p)).map((each) => each.name)).toEqual([
      "설렘",
      "뿌듯함",
      "행복해",
      "평온함",
      "여유로움",
      "열정가득",
      "피곤함",
      "속상함",
      ...LATER,
    ]);
    const twice = await as(api, p.cookie).write("POST", "/v1/emotions/reorder", {
      order: [JOY, JOY],
      today: TODAY,
    });
    expect(twice.status).toBe(400);
    expect(twice.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/order" });
    expect((await listed(p)).map((each) => each.name)[0]).toBe("설렘");
    await expectFoldIsProjection(api, p);
  });
});

describe("emotion-more F4: where the six are seen", () => {
  test("record.emotions.13: the month counts 우울함's days, a hidden one's too, and a tie goes to 산책 that stood before the six", async () => {
    const p = await person(api, boss, "em13");
    const walk = emotionId();
    await storedBefore(p, { id: walk, name: "산책", emoji: "🚶", order: 9, face: "emoji" });
    await mood(api, p, "2026-11-02", GLOOMY);
    await mood(api, p, "2026-11-03", GLOOMY);
    await mood(api, p, "2026-11-04", JOY);
    await mood(api, p, "2026-11-05", JOY);
    await mood(api, p, "2026-11-06", walk);
    await mood(api, p, "2026-11-07", walk);
    await as(api, p.cookie).write("POST", `/v1/emotions/${GLOOMY}/hide`, { today: TODAY });
    const got = await monthOf(api, p, "2026-11", ["moods"]);
    expect(got.moods).toEqual(
      expect.arrayContaining([
        { emotionId: GLOOMY, days: 2 },
        { emotionId: JOY, days: 2 },
        { emotionId: walk, days: 2 },
      ]),
    );
    expect(got.topMood).toBe(walk);
  });
});
