import { isPlannedDay, routineAchievement, type StickerState } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import {
  FIXED_NOW,
  setNow,
  signInAs,
  startApi,
  type StartedApi,
} from "../../../tools/test-support/api.ts";
import { as, journalOf, person, TODAY, uuid7 } from "./support.ts";

import {
  DAY_MS,
  expectFoldIsProjection,
  make,
  MON_WED_FRI,
  rest,
  restsOf,
  routinesOf,
  stick,
  stickerId,
  stickersOf,
  TUE_THU,
  useApi,
} from "./routine-support.ts";
let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  useApi(api);
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

describe("sticking", () => {
  test("routine.check.01: a sticker on the Wednesday of a Monday-Wednesday-Friday routine is a planned one", async () => {
    const p = await person(api, boss, "rc1");
    const id = await make(p, "운동", MON_WED_FRI);
    const made = await stick(p, id, TODAY);
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({ routineId: id, on: TODAY });
    expect(made.body.meta.scopes).toEqual(["routine:month:2026-11"]);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "routine/RoutineAdded",
      "routine/StickerPlaced",
    ]);
  });

  test("routine.check.02: a day ahead and an archived routine take no sticker", async () => {
    const p = await person(api, boss, "rc2");
    const id = await make(p, "운동", MON_WED_FRI);
    const ahead = await stick(p, id, "2026-11-27");
    expect(ahead.status).toBe(400);
    expect(ahead.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/on" });
    await as(api, p.cookie).write("POST", `/v1/routines/${id}/archive`, { today: TODAY });
    const archived = await stick(p, id, "2026-11-25");
    expect(archived.status).toBe(409);
    expect(archived.body.error.code).toBe("ROUTINE_CONFLICT");
  });

  test("routine.check.03: a routine has one sticker a day, and the same write sent again is the same sticker", async () => {
    const p = await person(api, boss, "rc3");
    const id = await make(p, "운동", MON_WED_FRI);
    const sid = stickerId();
    const key = uuid7();
    const body = { id: sid, routineId: id, on: TODAY, today: TODAY };
    const first = await as(api, p.cookie).write("POST", "/v1/stickers", body, key);
    expect(first.status).toBe(200);
    const again = await as(api, p.cookie).write("POST", "/v1/stickers", body, key);
    expect(again.body.data).toEqual(first.body.data);
    const second = await stick(p, id, TODAY, stickerId());
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("STICKER_CONFLICT");
    expect(await stickersOf(p)).toHaveLength(1);
    const sameIdRetry = await stick(p, id, TODAY, sid);
    expect(sameIdRetry.status).toBe(200);
    expect(await stickersOf(p)).toHaveLength(1);
  });

  test("routine.check.04: taking a sticker off removes it, and the journal keeps that it was stuck and taken off", async () => {
    const p = await person(api, boss, "rc4");
    const id = await make(p, "운동", MON_WED_FRI);
    const sid: string = (await stick(p, id, TODAY)).body.data.id;
    const off = await as(api, p.cookie).write("DELETE", `/v1/stickers/${sid}`);
    expect(off.status).toBe(200);
    expect(await stickersOf(p)).toEqual([]);
    expect(await journalOf(api, p.id)).toEqual([
      { type: "routine/RoutineAdded", cause: null },
      { type: "routine/StickerPlaced", cause: null },
      { type: "routine/StickerRemoved", cause: "correction" },
    ]);
    expect((await stick(p, id, TODAY)).status).toBe(200);
  });

  test("routine.check.05: taking off a sticker that is already off is 404", async () => {
    const p = await person(api, boss, "rc5");
    const id = await make(p, "운동", MON_WED_FRI);
    const sid: string = (await stick(p, id, TODAY)).body.data.id;
    await as(api, p.cookie).write("DELETE", `/v1/stickers/${sid}`);
    const again = await as(api, p.cookie).write("DELETE", `/v1/stickers/${sid}`);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("STICKER_NOT_FOUND");
  });

  test("routine.check.06: a sticker for last Friday is that Friday's", async () => {
    const p = await person(api, boss, "rc6");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    const made = await stick(p, id, "2026-11-20");
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({ on: "2026-11-20" });
    const list = await as(api, p.cookie).query("/v1/stickers", {
      where: { on: { $gte: "2026-11-01", $lte: "2026-11-30" } },
    });
    expect(list.body.data.items.map((each: StickerState) => each.on)).toEqual(["2026-11-20"]);
  });

  test("routine.check.07: a day before the routine was made takes no sticker", async () => {
    const p = await person(api, boss, "rc7");
    const id = await make(p, "운동", MON_WED_FRI);
    const before = await stick(p, id, "2026-11-24");
    expect(before.status).toBe(400);
    expect(before.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/on" });
    expect(await stickersOf(p)).toEqual([]);
  });

  test("routine.check.08: a month of stickers is read by QUERY, in day order, and no other month comes", async () => {
    const p = await person(api, boss, "rc8");
    const a = await make(p, "운동", [0, 1, 2, 3, 4, 5, 6], 30);
    const b = await make(p, "독서", [0, 1, 2, 3, 4, 5, 6], 30);
    await stick(p, a, "2026-11-25");
    await stick(p, b, "2026-11-03");
    await stick(p, a, "2026-10-30");
    await stick(p, a, "2026-11-10");
    const list = await as(api, p.cookie).query("/v1/stickers", {
      where: { on: { $gte: "2026-11-01", $lte: "2026-11-30" } },
      sort: [{ field: "on", dir: "asc" }],
    });
    expect(list.body.data.items.map((each: StickerState) => each.on)).toEqual([
      "2026-11-03",
      "2026-11-10",
      "2026-11-25",
    ]);
    const byRoutine = await as(api, p.cookie).query("/v1/stickers", { where: { routineId: b } });
    expect(byRoutine.body.data.items).toHaveLength(1);
  });
});

describe("the days of a routine", () => {
  test("routine.check.09: resting the Wednesday and sticking Monday and Friday is two over two", async () => {
    const p = await person(api, boss, "rc9");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    setNow(FIXED_NOW - 9 * DAY_MS);
    const day = "2026-11-18";
    expect((await rest(p, [id], { from: day, to: day, today: "2026-11-16" })).status).toBe(200);
    setNow(FIXED_NOW);
    await stick(p, id, "2026-11-16");
    await stick(p, id, "2026-11-20");
    const result = routineAchievement(
      await routinesOf(p),
      await restsOf(p),
      await stickersOf(p),
      { from: "2026-11-16", to: "2026-11-22" },
      TODAY,
    );
    expect(result).toEqual({ occurrences: 2, stuck: 2 });
  });

  test("routine.check.10: a day off and a weekday that is not planned are not occurrences, and nothing counts a streak", async () => {
    const p = await person(api, boss, "rc10");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    setNow(FIXED_NOW - 9 * DAY_MS);
    await rest(p, [id], { from: "2026-11-18", to: "2026-11-18", today: "2026-11-16" });
    setNow(FIXED_NOW);
    const [routine] = await routinesOf(p);
    const rests = await restsOf(p);
    if (routine === undefined) throw new Error("no routine");
    expect(isPlannedDay(routine, rests, "2026-11-17")).toBe(false);
    expect(isPlannedDay(routine, rests, "2026-11-18")).toBe(false);
    expect(isPlannedDay(routine, rests, "2026-11-20")).toBe(true);
    const operations = (
      await import("../../../docs/api/operations.json", { with: { type: "json" } })
    ).default;
    // the routines' own operations: the weather plugin does send notifications, but about rain
    const ofRoutine = operations.filter((operation) => operation.plugin === "routine");
    expect(ofRoutine.length).toBeGreaterThan(0);
    expect(JSON.stringify(ofRoutine).toLowerCase()).not.toMatch(/streak|reminder|notification/);
  });
});

describe("a routine with no weekday (D68)", () => {
  test("routine.anyday.01: it is made with no weekday and stuck on any day that has come, before it was made too", async () => {
    const p = await person(api, boss, "ra1");
    const id = await make(p, "스트레칭", [], 2);
    const [routine] = await routinesOf(p);
    expect(routine?.dayRules).toEqual([{ from: "2026-11-23", days: [] }]);
    for (const on of [TODAY, "2026-11-24", "2026-11-23", "2026-11-10"]) {
      const made = await stick(p, id, on);
      expect(made.status).toBe(200);
      expect(made.body.data).toEqual({ id: expect.any(String), routineId: id, on });
    }
    expect((await stickersOf(p)).map((each) => each.on)).toEqual([
      "2026-11-10",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
    ]);
    await expectFoldIsProjection(p);
  });

  test("routine.anyday.02: a day ahead is refused, one sticker a day, and a sticker taken off is gone", async () => {
    const p = await person(api, boss, "ra2");
    const id = await make(p, "스트레칭", [], 2);
    const ahead = await stick(p, id, "2026-11-26");
    expect(ahead.status).toBe(400);
    expect(ahead.body.error.field).toBe("/on");
    const first = await stick(p, id, TODAY);
    expect(first.status).toBe(200);
    expect((await stick(p, id, TODAY)).status).toBe(409);
    const off = await as(api, p.cookie).write("DELETE", `/v1/stickers/${first.body.data.id}`);
    expect(off.status).toBe(200);
    expect(await stickersOf(p)).toEqual([]);
    await expectFoldIsProjection(p);
  });

  test("routine.anyday.03: a routine with weekdays is stuck only on its occurrences, and not before it was made", async () => {
    const p = await person(api, boss, "ra3");
    const id = await make(p, "운동", TUE_THU, 9);
    // Wednesday the 25th is not a day of a Tuesday-Thursday routine; the 24th (a Tuesday) is
    const off = await stick(p, id, TODAY);
    expect(off.status).toBe(400);
    expect(off.body.error.field).toBe("/on");
    expect((await stick(p, id, "2026-11-24")).status).toBe(200);
    // the 12th is a Thursday, before the routine was made on the 16th
    expect((await stick(p, id, "2026-11-12")).status).toBe(400);
    expect(await stickersOf(p)).toHaveLength(1);
  });

  test("routine.anyday.04: a routine with no weekday has no days to rest", async () => {
    const p = await person(api, boss, "ra4");
    const anyday = await make(p, "스트레칭", [], 9);
    const weekly = await make(p, "운동", MON_WED_FRI, 9);
    const refused = await rest(p, [anyday], { from: TODAY, to: TODAY });
    expect(refused.status).toBe(400);
    expect(refused.body.error.field).toBe("/routines");
    expect((await rest(p, [weekly, anyday], { from: TODAY, to: TODAY })).status).toBe(400);
    expect(await restsOf(p)).toEqual([]);
    expect((await rest(p, [weekly], { from: TODAY, to: TODAY })).status).toBe(200);
  });

  test("routine.anyday.05: changing the weekdays to none and back begins today and leaves the past as it was", async () => {
    const p = await person(api, boss, "ra5");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    expect((await stick(p, id, "2026-11-20")).status).toBe(200);
    const toNone = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      days: [],
      today: TODAY,
    });
    expect(toNone.status).toBe(200);
    expect(toNone.body.data.dayRules.at(-1)).toEqual({ from: TODAY, days: [] });
    // the 17th was a Tuesday of the weekday time: it is still not a day of the routine
    expect((await stick(p, id, "2026-11-17")).status).toBe(400);
    expect((await stick(p, id, TODAY)).status).toBe(200);
    const routines = await routinesOf(p);
    expect(
      routineAchievement(
        routines,
        [],
        await stickersOf(p),
        { from: "2026-11-16", to: "2026-11-30" },
        TODAY,
      ),
    ).toEqual({ occurrences: 4, stuck: 1 });
    // with a sticker today the change back begins tomorrow
    const back = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      days: TUE_THU,
      today: TODAY,
    });
    expect(back.status).toBe(200);
    expect(back.body.data.dayRules.at(-1)).toEqual({ from: "2026-11-26", days: [2, 4] });
    await expectFoldIsProjection(p);
  });

  test("routine.anyday.17: the today the device sends is the one a day ahead is judged by, so the day before today's date is still today in the small hours, and a today days behind is taken as the offline device's day", async () => {
    const p = await person(api, boss, "ra17");
    const id = await make(p, "스트레칭", [], 9);
    // a person whose day begins at six, at half past one: the device sends yesterday's date as today
    const ahead = await stick(p, id, TODAY, undefined, "2026-11-24");
    expect(ahead.status).toBe(400);
    expect(ahead.body.error.field).toBe("/on");
    expect((await stick(p, id, "2026-11-24", undefined, "2026-11-24")).status).toBe(200);
    expect((await stickersOf(p)).map((each) => each.on)).toEqual(["2026-11-24"]);
    // a today behind the person's day is what an offline device wrote on that day: it is taken, and judged by that day
    expect((await stick(p, id, "2026-11-20", undefined, "2026-11-20")).status).toBe(200);
    expect((await stick(p, id, "2026-11-21", undefined, "2026-11-20")).status).toBe(400);
    // a today more than a day ahead is a wrong clock
    expect((await stick(p, id, TODAY, undefined, "2026-11-28")).status).toBe(400);
  });

  test("routine.anyday.06: an archived routine takes no sticker from its archiving on, and the days before it keep theirs", async () => {
    const p = await person(api, boss, "ra6");
    const id = await make(p, "스트레칭", [], 9);
    expect((await stick(p, id, "2026-11-20")).status).toBe(200);
    const archived = await as(api, p.cookie).write("POST", `/v1/routines/${id}/archive`, {
      today: TODAY,
    });
    expect(archived.status).toBe(200);
    expect((await stick(p, id, TODAY)).status).toBe(409);
    expect((await stick(p, id, "2026-11-21")).status).toBe(200);
    expect(await stickersOf(p)).toHaveLength(2);
  });
});
