import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { dayOf, daysOf, expectFoldIsProjection, PAST, text, TOMORROW } from "./record-support.ts";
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

const diary = (p: Awaited<ReturnType<typeof person>>, day: string, value: string) =>
  text(api, p, "diary", day, value);

describe("the diary of a day", () => {
  test("record.diary.01: a saved diary reads back the same, and saving the same text adds no fact", async () => {
    const p = await person(api, boss, "dy1");
    const saved = await diary(p, TODAY, "오늘은 길게 썼다.\n둘째 줄.");
    expect(saved.status).toBe(200);
    expect(saved.body.data).toEqual({ day: TODAY, diary: "오늘은 길게 썼다.\n둘째 줄." });
    expect(saved.body.meta.scopes).toEqual(["record:month:2026-11"]);
    expect(await dayOf(api, p, TODAY)).toEqual({
      day: TODAY,
      diary: "오늘은 길게 썼다.\n둘째 줄.",
    });
    const again = await diary(p, TODAY, "오늘은 길게 썼다.\n둘째 줄.");
    expect(again.status).toBe(200);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual(["record/DiarySaved"]);
    const long = await diary(p, PAST, "가".repeat(10000));
    expect(long.status).toBe(200);
    await expectFoldIsProjection(api, p);
  });

  test("record.diary.06: a month read gives the length of a diary and not the diary, and reading the day gives it whole", async () => {
    const p = await person(api, boss, "dy6");
    await diary(p, TODAY, "가".repeat(9000));
    await text(api, p, "line", TODAY, "한 줄");
    const month = await as(api, p.cookie).query("/v1/days", {
      where: { day: { $gte: "2026-11-01", $lte: "2026-11-30" } },
    });
    expect(month.body.data.items).toEqual([{ day: TODAY, line: "한 줄", diaryLength: 9000 }]);
    const whole = await as(api, p.cookie).get(`/v1/days/${TODAY}`);
    expect(whole.body.data).toEqual({ day: TODAY, line: "한 줄", diary: "가".repeat(9000) });
    const empty = await as(api, p.cookie).get(`/v1/days/${PAST}`);
    expect(empty.body.data).toEqual({ day: PAST });
    const bad = await as(api, p.cookie).get("/v1/days/2026-13-45");
    expect(bad.status).toBe(400);
    expect(bad.body.error.field).toBe("/id");
    const other = await person(api, boss, "dy6b");
    expect(
      await as(api, other.cookie)
        .get(`/v1/days/${TODAY}`)
        .then((r) => r.body.data),
    ).toEqual({ day: TODAY });
  });

  test("record.diary.02: each save is a whole version in the journal and the last one is what the day shows", async () => {
    const p = await person(api, boss, "dy2");
    await diary(p, TODAY, "처음");
    await diary(p, TODAY, "처음, 그리고 고침");
    await diary(p, TODAY, "완전히 다시");
    expect(await dayOf(api, p, TODAY)).toEqual({ day: TODAY, diary: "완전히 다시" });
    const facts = await api.db
      .prepare(
        "SELECT payload FROM journal WHERE owner = ? AND type = 'record/DiarySaved' ORDER BY seq",
      )
      .bind(p.id)
      .all<{ payload: string }>();
    expect(facts.results.map((row) => JSON.parse(row.payload).text)).toEqual([
      "처음",
      "처음, 그리고 고침",
      "완전히 다시",
    ]);
  });

  test("record.diary.03: an empty diary or blanks only leave the day without one, and the clearing is recorded", async () => {
    const p = await person(api, boss, "dy3");
    await diary(p, TODAY, "지울 글");
    const blank = await diary(p, TODAY, " \n\t ");
    expect(blank.body.data).toEqual({ day: TODAY });
    expect(await daysOf(api, p)).toEqual([]);
    const nothing = await diary(p, PAST, "   ");
    expect(nothing.status).toBe(200);
    expect(await daysOf(api, p)).toEqual([]);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "record/DiarySaved",
      "record/DiaryCleared",
    ]);
    await expectFoldIsProjection(api, p);
  });

  test("record.diary.04: a ten-thousand-and-first character and a day ahead are not saved", async () => {
    const p = await person(api, boss, "dy4");
    const long = await diary(p, TODAY, "가".repeat(10001));
    expect(long.status).toBe(400);
    const ahead = await diary(p, TOMORROW, "내일의 일기");
    expect(ahead.status).toBe(400);
    expect(ahead.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/id" });
    expect(await journalOf(api, p.id)).toEqual([]);
  });

  test("record.diary.05: two devices saving the same day leave the last one, and the journal folds to it", async () => {
    const p = await person(api, boss, "dy5");
    await diary(p, TODAY, "기기 하나의 글");
    await diary(p, TODAY, "기기 둘의 글");
    expect(await dayOf(api, p, TODAY)).toEqual({ day: TODAY, diary: "기기 둘의 글" });
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "record/DiarySaved",
      "record/DiarySaved",
    ]);
    await expectFoldIsProjection(api, p);
  });
});
