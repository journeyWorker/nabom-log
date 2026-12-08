import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import {
  daysOf,
  emotionId,
  emotionsOf,
  expectFoldIsProjection,
  mood,
  PAST,
  text,
  TOMORROW,
} from "./record-support.ts";
import { as, journalOf, person, TODAY } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const [PROUD, HAPPY, , , , , TIRED] = DEFAULT_EMOTIONS.map((emotion) => emotion.id);

describe("the mood of a day", () => {
  test("record.mood.01: choosing an emotion makes it the day's, and another choice replaces it", async () => {
    const p = await person(api, boss, "rd1");
    const first = await mood(api, p, TODAY, PROUD ?? "");
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ day: TODAY, mood: PROUD });
    expect(first.body.meta.scopes).toEqual(["record:month:2026-11"]);
    const again = await mood(api, p, TODAY, PROUD ?? "");
    expect(again.status).toBe(200);
    const second = await mood(api, p, PAST, HAPPY ?? "");
    expect(second.body.data).toEqual({ day: PAST, mood: HAPPY });
    const replaced = await mood(api, p, TODAY, HAPPY ?? "");
    expect(replaced.body.data).toEqual({ day: TODAY, mood: HAPPY });
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "record/MoodSet",
      "record/MoodSet",
      "record/MoodSet",
    ]);
    await expectFoldIsProjection(api, p);
  });

  test("record.mood.02: a day ahead, an emotion not in the list and a hidden one are not chosen", async () => {
    const p = await person(api, boss, "rd2");
    const ahead = await mood(api, p, TOMORROW, PROUD ?? "");
    expect(ahead.status).toBe(400);
    expect(ahead.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/id" });
    const unknown = await mood(api, p, TODAY, emotionId());
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("EMOTION_NOT_FOUND");
    await as(api, p.cookie).write("POST", `/v1/emotions/${TIRED}/hide`, { today: TODAY });
    const hidden = await mood(api, p, TODAY, TIRED ?? "");
    expect(hidden.status).toBe(409);
    expect(hidden.body.error.code).toBe("EMOTION_CONFLICT");
    expect(await daysOf(api, p)).toEqual([]);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual(["record/EmotionHidden"]);
  });

  test("record.mood.03: taking the emotion off keeps both facts, and taking it off again ends as it was", async () => {
    const p = await person(api, boss, "rd3");
    await mood(api, p, TODAY, PROUD ?? "");
    const cleared = await as(api, p.cookie).write("POST", `/v1/days/${TODAY}/clear-mood`, {
      today: TODAY,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data).toEqual({ day: TODAY });
    const again = await as(api, p.cookie).write("POST", `/v1/days/${TODAY}/clear-mood`, {
      today: TODAY,
    });
    expect(again.status).toBe(200);
    expect(await daysOf(api, p)).toEqual([]);
    expect(await journalOf(api, p.id)).toEqual([
      { type: "record/MoodSet", cause: null },
      { type: "record/MoodCleared", cause: "correction" },
    ]);
    await expectFoldIsProjection(api, p);
  });

  test("record.mood.04: a line of a hundred characters is kept, and an empty one takes it away", async () => {
    const p = await person(api, boss, "rd4");
    const hundred = "가".repeat(100);
    const set = await text(api, p, "line", TODAY, hundred);
    expect(set.status).toBe(200);
    expect(set.body.data).toEqual({ day: TODAY, line: hundred });
    const same = await text(api, p, "line", TODAY, hundred);
    expect(same.status).toBe(200);
    const cleared = await text(api, p, "line", TODAY, "");
    expect(cleared.body.data).toEqual({ day: TODAY });
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "record/LineSet",
      "record/LineCleared",
    ]);
    await expectFoldIsProjection(api, p);
  });

  test("record.mood.05: a hundred and first character, a line break and a day ahead are not saved", async () => {
    const p = await person(api, boss, "rd5");
    const long = await text(api, p, "line", TODAY, "가".repeat(101));
    expect(long.status).toBe(400);
    const broken = await text(api, p, "line", TODAY, "첫째\n둘째");
    expect(broken.status).toBe(400);
    const ahead = await text(api, p, "line", TOMORROW, "내일");
    expect(ahead.status).toBe(400);
    expect(ahead.body.error.field).toBe("/id");
    expect(await journalOf(api, p.id)).toEqual([]);
  });
});

describe("the emotions", () => {
  test("record.mood.06: the defaults start the list, and one is added, changed, hidden and moved", async () => {
    const p = await person(api, boss, "rd6");
    const start = await emotionsOf(api, p);
    expect(start.map((emotion) => emotion.name)).toEqual([
      "뿌듯함",
      "행복해",
      "평온함",
      "여유로움",
      "열정가득",
      "설렘",
      "피곤함",
      "속상함",
      "즐거움",
      "화남",
      "우울함",
      "생각많음",
      "무념무상",
      "불안함",
      "기분좋음",
      "그럭저럭괜찮음",
      "무기력",
      "답답함",
    ]);
    expect(start.every((emotion) => emotion.face === "builtin" && !emotion.hidden)).toBe(true);
    const added = emotionId();
    const made = await as(api, p.cookie).write("POST", "/v1/emotions", {
      id: added,
      name: "  고마움 ",
      emoji: "🙏",
      today: TODAY,
    });
    expect(made.body.data).toMatchObject({
      id: added,
      name: "고마움",
      emoji: "🙏",
      order: 19,
      face: "emoji",
    });
    expect(made.body.meta.scopes).toEqual(["record:moods"]);
    const renamed = await as(api, p.cookie).write("PATCH", `/v1/emotions/${PROUD}`, {
      name: "자랑스러움",
      emoji: "🏆",
      today: TODAY,
    });
    expect(renamed.body.data).toMatchObject({ name: "자랑스러움", emoji: "🏆", face: "emoji" });
    const hid = await as(api, p.cookie).write("POST", `/v1/emotions/${TIRED}/hide`, {
      today: TODAY,
    });
    expect(hid.body.data).toMatchObject({ id: TIRED, hidden: true });
    const order = (await emotionsOf(api, p)).map((emotion) => emotion.id).toReversed();
    const moved = await as(api, p.cookie).write("POST", "/v1/emotions/reorder", {
      order,
      today: TODAY,
    });
    expect(moved.body.data).toEqual({ order });
    expect((await emotionsOf(api, p)).map((emotion) => emotion.id)).toEqual(order);
    const shown = await as(api, p.cookie).write("POST", `/v1/emotions/${TIRED}/show`, {
      today: TODAY,
    });
    expect(shown.body.data).toMatchObject({ id: TIRED, hidden: false });
    const sameShow = await as(api, p.cookie).write("POST", `/v1/emotions/${TIRED}/show`, {
      today: TODAY,
    });
    expect(sameShow.status).toBe(200);
    const others = await person(api, boss, "rd6b");
    expect((await emotionsOf(api, others)).map((emotion) => emotion.name)[0]).toBe("뿌듯함");
    await expectFoldIsProjection(api, p);
  });

  test("record.mood.07: a blank name, a name of nine, two emojis and an order that names one twice are not saved", async () => {
    const p = await person(api, boss, "rd7");
    const create = (body: Record<string, unknown>) =>
      as(api, p.cookie).write("POST", "/v1/emotions", { id: emotionId(), today: TODAY, ...body });
    expect((await create({ name: "   ", emoji: "🙂" })).body.error).toMatchObject({
      code: "INPUT_INVALID",
      field: "/name",
    });
    expect((await create({ name: "아홉글자이름입니다만", emoji: "🙂" })).status).toBe(400);
    expect((await create({ name: "둘", emoji: "🙂🙂" })).status).toBe(400);
    const twice = await as(api, p.cookie).write("POST", "/v1/emotions/reorder", {
      order: [PROUD, PROUD],
      today: TODAY,
    });
    expect(twice.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/order" });
    const missing = await as(api, p.cookie).write("PATCH", `/v1/emotions/${emotionId()}`, {
      name: "없음",
      today: TODAY,
    });
    expect(missing.status).toBe(404);
    const empty = await as(api, p.cookie).write("PATCH", `/v1/emotions/${PROUD}`, { today: TODAY });
    expect(empty.status).toBe(400);
    expect(await journalOf(api, p.id)).toEqual([]);
    expect((await emotionsOf(api, p)).map((emotion) => emotion.name)[0]).toBe("뿌듯함");
  });

  test("record.mood.08: a hidden or renamed emotion stays on the days it was chosen, and a day with none is not listed", async () => {
    const p = await person(api, boss, "rd8");
    await mood(api, p, PAST, TIRED ?? "");
    await mood(api, p, TODAY, PROUD ?? "");
    await text(api, p, "line", "2026-11-18", "한 줄만");
    await as(api, p.cookie).write("POST", `/v1/emotions/${TIRED}/hide`, { today: TODAY });
    await as(api, p.cookie).write("PATCH", `/v1/emotions/${TIRED}`, { name: "지침", today: TODAY });
    const month = await as(api, p.cookie).query("/v1/days", {
      where: { day: { $gte: "2026-11-01", $lte: "2026-11-30" } },
    });
    expect(month.body.data.items).toEqual([
      { day: "2026-11-18", line: "한 줄만" },
      { day: PAST, mood: TIRED },
      { day: TODAY, mood: PROUD },
    ]);
    const list = await emotionsOf(api, p);
    expect(list.find((emotion) => emotion.id === TIRED)).toMatchObject({
      name: "지침",
      hidden: true,
    });
    const page = await as(api, p.cookie).query("/v1/days", {}, "?limit=2");
    expect(page.body.data.items).toHaveLength(2);
    expect(typeof page.body.data.nextCursor).toBe("string");
    await expectFoldIsProjection(api, p);
  });
});
