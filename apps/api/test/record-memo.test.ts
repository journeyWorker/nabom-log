import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { dayOf, daysOf, expectFoldIsProjection, PAST, text, TOMORROW } from "./record-support.ts";
import { journalOf, person, TODAY } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

describe("the memo of a day", () => {
  test("record.memo.01: a memo is written on a day that is gone, on today and on one that has not come, and a diary still is not", async () => {
    const p = await person(api, boss, "mm1");
    for (const day of [PAST, TODAY, TOMORROW]) {
      expect((await text(api, p, "memo", day, "첫 줄\n둘째 줄")).status).toBe(200);
      expect(await dayOf(api, p, day)).toEqual({ day, memo: "첫 줄\n둘째 줄" });
    }
    expect(await daysOf(api, p)).toEqual(
      [PAST, TODAY, TOMORROW].map((day) => ({ day, memoLength: 8 })),
    );
    expect((await text(api, p, "diary", TOMORROW, "내일의 일기")).status).toBe(400);
    expect((await text(api, p, "memo", TODAY, "가".repeat(2001))).status).toBe(400);
    await expectFoldIsProjection(api, p);
  });

  test("record.memo.02: two devices saving the same day leave the last one", async () => {
    const p = await person(api, boss, "mm2");
    await text(api, p, "memo", TODAY, "기기 하나의 글");
    await text(api, p, "memo", TODAY, "기기 둘의 글");
    expect(await dayOf(api, p, TODAY)).toEqual({ day: TODAY, memo: "기기 둘의 글" });
    await expectFoldIsProjection(api, p);
  });

  test("record.memo.03: a memo stays when the day's other texts are emptied, and blanks take it away", async () => {
    const p = await person(api, boss, "mm3");
    await text(api, p, "memo", TODAY, "남을 글");
    await text(api, p, "line", TODAY, "한 줄");
    await text(api, p, "diary", TODAY, "일기");
    await text(api, p, "line", TODAY, "");
    await text(api, p, "diary", TODAY, " ");
    expect(await dayOf(api, p, TODAY)).toEqual({ day: TODAY, memo: "남을 글" });
    await text(api, p, "memo", TODAY, " \n ");
    expect(await daysOf(api, p)).toEqual([]);
    expect((await journalOf(api, p.id)).at(-1)?.type).toBe("record/MemoCleared");
    await expectFoldIsProjection(api, p);
  });
});
