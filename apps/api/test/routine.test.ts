import { isPlannedDay, moreCandidates, routineAchievement, type StickerState } from "@nabom/domain";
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
    expect(made.body.data).toMatchObject({ routineId: id, on: TODAY, kind: "planned" });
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
    expect(made.body.data).toMatchObject({ on: "2026-11-20", kind: "planned" });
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

describe("bonus stickers", () => {
  test("routine.more.01: a sticker on a day the routine is not planned is a bonus, and the denominator does not move", async () => {
    const p = await person(api, boss, "mo1");
    const planned = await make(p, "운동", [2, 4], 9);
    const mon = await make(p, "독서", MON_WED_FRI, 9);
    const day = TODAY;
    const routines = await routinesOf(p);
    const before = routineAchievement(
      routines,
      [],
      [],
      { from: "2026-11-16", to: "2026-11-22" },
      TODAY,
    );
    const candidates = moreCandidates(routines, [], await stickersOf(p), day, TODAY).map(
      (each) => each.id,
    );
    expect(candidates).toEqual([planned]);
    const made = await stick(p, planned, day);
    expect(made.body.data.kind).toBe("more");
    const stickers = await stickersOf(p);
    expect(
      routineAchievement(routines, [], stickers, { from: "2026-11-16", to: "2026-11-22" }, TODAY),
    ).toEqual(before);
    expect(routineAchievement(routines, [], stickers, { from: TODAY, to: TODAY }, TODAY)).toEqual({
      occurrences: 1,
      stuck: 0,
    });
    expect(mon).toBeDefined();
  });

  test("routine.more.02: a day ahead takes none, a routine already stuck is not offered, and a day when every routine is planned offers none", async () => {
    const p = await person(api, boss, "mo2");
    const off = await make(p, "운동", [2, 4], 9);
    await make(p, "독서", MON_WED_FRI, 9);
    const refused = await stick(p, off, "2026-11-26");
    expect(refused.status).toBe(400);
    const routines = await routinesOf(p);
    expect(moreCandidates(routines, [], [], "2026-11-26", TODAY)).toEqual([]);
    await stick(p, off, TODAY);
    expect(moreCandidates(routines, [], await stickersOf(p), TODAY, TODAY)).toEqual([]);
    expect(moreCandidates(routines, [], [], "2026-11-23", TODAY).map((each) => each.name)).toEqual([
      "운동",
    ]);
    const all = routines.map((each) => ({
      ...each,
      dayRules: [{ from: each.createdOn, days: [0, 1, 2, 3, 4, 5, 6] }],
    }));
    expect(moreCandidates(all, [], [], TODAY, TODAY)).toEqual([]);
  });

  test("routine.more.07: a sticker keeps its kind when the weekdays change afterwards", async () => {
    const p = await person(api, boss, "mo7");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    const planned = (await stick(p, id, "2026-11-20")).body.data;
    expect(planned.kind).toBe("planned");
    await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, { days: TUE_THU, today: TODAY });
    const more = (await stick(p, id, "2026-11-19")).body.data;
    expect(more.kind).toBe("more");
    expect((await stickersOf(p)).map((each) => [each.on, each.kind])).toEqual([
      ["2026-11-19", "more"],
      ["2026-11-20", "planned"],
    ]);
  });
});
