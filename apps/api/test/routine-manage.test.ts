import { isPlannedDay, type RoutineState, routineAchievement } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import {
  FIXED_NOW,
  setNow,
  signInAs,
  startApi,
  type StartedApi,
} from "../../../tools/test-support/api.ts";
import { as, journalOf, person, TODAY } from "./support.ts";

import {
  DAY_MS,
  expectFoldIsProjection,
  make,
  MON_WED_FRI,
  restId,
  rest,
  restsOf,
  routineId,
  routinesOf,
  stick,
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

describe("managing", () => {
  test("routine.manage.01: a new routine goes to the bottom of the list and its first occurrence is the day it was made", async () => {
    const p = await person(api, boss, "rm1");
    await make(p, "산책", TUE_THU);
    const id = await make(p, "운동", MON_WED_FRI);
    const list = await routinesOf(p);
    expect(list.map((each) => each.name)).toEqual(["산책", "운동"]);
    expect(list[1]).toMatchObject({
      id,
      createdOn: TODAY,
      dayRules: [{ from: TODAY, days: [1, 3, 5] }],
      order: 2,
    });
    expect(isPlannedDay(list[1] as RoutineState, [], "2026-11-23")).toBe(false);
    expect(isPlannedDay(list[1] as RoutineState, [], TODAY)).toBe(true);
  });

  test("routine.manage.02: a blank name, a nine-character name, a weekday that is none and a color that is none make no routine", async () => {
    const p = await person(api, boss, "rm2");
    const send = (body: Record<string, unknown>) =>
      as(api, p.cookie).write("POST", "/v1/routines", {
        id: routineId(),
        color: "green",
        today: TODAY,
        ...body,
      });
    for (const body of [
      { name: "", days: [1] },
      { name: "   ", days: [1] },
      { name: "아홉글자이름이에요요", days: [1] },
      { name: "운동", days: [7] },
      { name: "운동", days: [1], color: "red" },
    ]) {
      const refused = await send(body);
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
    }
    expect(await routinesOf(p)).toEqual([]);
  });

  test("routine.manage.03: new weekdays begin today and the past occurrences stay as they were", async () => {
    const p = await person(api, boss, "rm3");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    const changed = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      days: TUE_THU,
      today: TODAY,
    });
    expect(changed.status).toBe(200);
    const routine = changed.body.data as RoutineState;
    expect(routine.dayRules.map((rule) => [rule.from, rule.days])).toEqual([
      ["2026-11-16", [1, 3, 5]],
      [TODAY, [2, 4]],
    ]);
    expect(isPlannedDay(routine, [], "2026-11-18")).toBe(true);
    expect(isPlannedDay(routine, [], "2026-11-20")).toBe(true);
    expect(isPlannedDay(routine, [], "2026-11-26")).toBe(true);
    expect(isPlannedDay(routine, [], "2026-11-27")).toBe(false);
    const renamed = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      name: "달리기",
      color: "blue",
      today: TODAY,
    });
    expect(renamed.body.data).toMatchObject({ name: "달리기", color: "blue" });
    expect((renamed.body.data as RoutineState).dayRules).toEqual(routine.dayRules);
    await expectFoldIsProjection(p);
  });

  test("routine.manage.04: with a sticker today the new weekdays begin tomorrow, and today keeps its occurrence", async () => {
    const p = await person(api, boss, "rm4");
    const id = await make(p, "운동", MON_WED_FRI, 9);
    await stick(p, id, TODAY);
    const changed = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      days: TUE_THU,
      today: TODAY,
    });
    const routine = changed.body.data as RoutineState;
    expect(routine.dayRules.map((rule) => rule.from)).toEqual(["2026-11-16", "2026-11-26"]);
    expect(isPlannedDay(routine, [], TODAY)).toBe(true);
    expect(isPlannedDay(routine, [], "2026-11-26")).toBe(true);
    const again = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      days: [0, 6],
      today: TODAY,
    });
    expect((again.body.data as RoutineState).dayRules.map((rule) => rule.from)).toEqual([
      "2026-11-16",
      "2026-11-26",
    ]);
    expect((again.body.data as RoutineState).dayRules.at(-1)?.days).toEqual([0, 6]);
  });

  test("routine.manage.05: a blank name is not saved and the routine stays as it was", async () => {
    const p = await person(api, boss, "rm5");
    const id = await make(p, "운동", MON_WED_FRI);
    const refused = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      name: "  ",
      today: TODAY,
    });
    expect(refused.status).toBe(400);
    const empty = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      name: "",
      today: TODAY,
    });
    expect(empty.status).toBe(400);
    expect((await routinesOf(p))[0]?.name).toBe("운동");
  });

  test("routine.manage.06: archiving begins today, or tomorrow when today has a sticker, and the past stickers stay", async () => {
    const p = await person(api, boss, "rm6");
    const plain = await make(p, "산책", [0, 1, 2, 3, 4, 5, 6], 9);
    const stuck = await make(p, "운동", [0, 1, 2, 3, 4, 5, 6], 9);
    await stick(p, plain, "2026-11-20");
    await stick(p, stuck, TODAY);
    const a = await as(api, p.cookie).write("POST", `/v1/routines/${plain}/archive`, {
      today: TODAY,
    });
    const b = await as(api, p.cookie).write("POST", `/v1/routines/${stuck}/archive`, {
      today: TODAY,
    });
    expect(a.body.data.archivedFrom).toBe(TODAY);
    expect(b.body.data.archivedFrom).toBe("2026-11-26");
    expect(await stickersOf(p)).toHaveLength(2);
    const [first] = await routinesOf(p);
    expect(first).toBeDefined();
    expect(isPlannedDay(a.body.data, [], "2026-11-24")).toBe(true);
    expect(isPlannedDay(a.body.data, [], TODAY)).toBe(false);
    expect(isPlannedDay(b.body.data, [], TODAY)).toBe(true);
    expect(isPlannedDay(b.body.data, [], "2026-11-26")).toBe(false);
    expect((await routinesOf(p)).map((each) => each.id).sort()).toEqual([plain, stuck].sort());
  });

  test("routine.manage.07: archiving an archived routine ends as it is, and an archived routine cannot be edited", async () => {
    const p = await person(api, boss, "rm7");
    const id = await make(p, "운동", MON_WED_FRI);
    const first = await as(api, p.cookie).write("POST", `/v1/routines/${id}/archive`, {
      today: TODAY,
    });
    const again = await as(api, p.cookie).write("POST", `/v1/routines/${id}/archive`, {
      today: TODAY,
    });
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual(first.body.data);
    expect(
      (await journalOf(api, p.id)).filter((row) => row.type === "routine/RoutineArchived"),
    ).toHaveLength(1);
    const edit = await as(api, p.cookie).write("PATCH", `/v1/routines/${id}`, {
      name: "새 이름",
      today: TODAY,
    });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe("ROUTINE_CONFLICT");
    expect(
      (
        await as(api, p.cookie).write("POST", `/v1/routines/${routineId()}/archive`, {
          today: TODAY,
        })
      ).status,
    ).toBe(404);
  });

  test("routine.manage.08: reordering puts the list in that order and the journal keeps it", async () => {
    const p = await person(api, boss, "rm8");
    const a = await make(p, "가", MON_WED_FRI);
    const b = await make(p, "나", MON_WED_FRI);
    const c = await make(p, "다", MON_WED_FRI);
    const done = await as(api, p.cookie).write("POST", "/v1/routines/reorder", {
      order: [c, a, b],
      today: TODAY,
    });
    expect(done.status).toBe(200);
    expect((await routinesOf(p)).map((each) => each.id)).toEqual([c, a, b]);
    expect((await journalOf(api, p.id)).at(-1)?.type).toBe("routine/RoutinesReordered");
    await expectFoldIsProjection(p);
  });

  test("routine.manage.09: an order that names a routine twice is refused; one that leaves a routine out puts it after them", async () => {
    const p = await person(api, boss, "rm9");
    const a = await make(p, "가", MON_WED_FRI);
    const b = await make(p, "나", MON_WED_FRI);
    const c = await make(p, "다", MON_WED_FRI);
    const refused = await as(api, p.cookie).write("POST", "/v1/routines/reorder", {
      order: [a, b, b],
      today: TODAY,
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/order" });
    expect((await routinesOf(p)).map((each) => each.name)).toEqual(["가", "나", "다"]);
    const taken = await as(api, p.cookie).write("POST", "/v1/routines/reorder", {
      order: [b, routineId()],
      today: TODAY,
    });
    expect(taken.status).toBe(200);
    expect(taken.body.data.order).toEqual([b, a, c]);
    expect((await routinesOf(p)).map((each) => each.name)).toEqual(["나", "가", "다"]);
    await expectFoldIsProjection(p);
  });
});

describe("days off", () => {
  test("routine.manage.10: a day off is not an occurrence, so it is not in the denominator", async () => {
    const p = await person(api, boss, "rm10");
    const id = await make(p, "운동", MON_WED_FRI);
    const made = await rest(p, [id], { from: TODAY, to: TODAY });
    expect(made.status).toBe(200);
    expect(made.body.data.items).toEqual([
      { restId: expect.any(String), routineId: id, from: TODAY, to: TODAY },
    ]);
    const [routine] = await routinesOf(p);
    expect(isPlannedDay(routine as RoutineState, await restsOf(p), TODAY)).toBe(false);
    expect(
      routineAchievement(
        await routinesOf(p),
        await restsOf(p),
        [],
        { from: TODAY, to: TODAY },
        TODAY,
      ),
    ).toEqual({ occurrences: 0, stuck: 0 });
    expect((await journalOf(api, p.id)).at(-1)?.type).toBe("routine/RestStarted");
  });

  test("routine.manage.10: one rest of three routines is read whole when paged one row at a time", async () => {
    const p = await person(api, boss, "rm10p");
    const ids = [
      await make(p, "가", MON_WED_FRI),
      await make(p, "나", MON_WED_FRI),
      await make(p, "다", TUE_THU),
    ];
    const made = await rest(p, ids, { from: TODAY, to: "2026-11-27" });
    expect(made.status).toBe(200);
    const seen: Array<string> = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const got = await as(api, p.cookie).get(
        `/v1/rest-periods?limit=1${cursor === undefined ? "" : `&cursor=${cursor}`}`,
      );
      expect(got.status).toBe(200);
      for (const row of got.body.data.items) seen.push(row.routineId);
      cursor = got.body.data.nextCursor;
      if (cursor === undefined) break;
    }
    expect(seen.toSorted()).toEqual(ids.toSorted());
  });

  test("routine.manage.11: days that already hold a sticker, and days gone by, are not days off", async () => {
    const p = await person(api, boss, "rm11");
    const id = await make(p, "운동", MON_WED_FRI);
    await stick(p, id, TODAY);
    const conflict = await rest(p, [id], { from: TODAY, to: "2026-11-28" });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("REST_PERIOD_CONFLICT");
    const open = await rest(p, [id], { from: TODAY, reviewOn: "2026-12-05" });
    expect(open.status).toBe(409);
    const past = await rest(p, [id], { from: "2026-11-24", to: "2026-11-26" });
    expect(past.status).toBe(400);
    expect(past.body.error.field).toBe("/from");
    const fine = await rest(p, [id], { from: "2026-11-26", to: "2026-11-27" });
    expect(fine.status).toBe(200);
    expect(await restsOf(p)).toHaveLength(1);
  });

  test("routine.manage.12: ending a rest that is on brings the routine back from today, and one that has not begun goes away", async () => {
    const p = await person(api, boss, "rm12");
    const a = await make(p, "운동", [0, 1, 2, 3, 4, 5, 6], 9);
    const b = await make(p, "독서", [0, 1, 2, 3, 4, 5, 6], 9);
    setNow(FIXED_NOW - 2 * DAY_MS);
    const ongoing = restId();
    await rest(
      p,
      [a, b],
      { from: "2026-11-23", reviewOn: "2026-12-01", today: "2026-11-23" },
      ongoing,
    );
    setNow(FIXED_NOW);
    const later = restId();
    await rest(p, [a], { from: "2026-12-01", to: "2026-12-03" }, later);
    const ended = await as(api, p.cookie).write("POST", `/v1/rest-periods/${ongoing}/end`, {
      today: TODAY,
    });
    expect(ended.status).toBe(200);
    expect(ended.body.data.items).toEqual([
      { restId: ongoing, routineId: a, from: "2026-11-23", to: "2026-11-24" },
      { restId: ongoing, routineId: b, from: "2026-11-23", to: "2026-11-24" },
    ]);
    const cancelled = await as(api, p.cookie).write("POST", `/v1/rest-periods/${later}/end`, {
      today: TODAY,
    });
    expect(cancelled.body.data.items).toEqual([]);
    expect((await restsOf(p)).map((row) => row.restId)).toEqual([ongoing, ongoing]);
    const types = (await journalOf(api, p.id)).map((row) => row.type);
    expect(types.filter((type) => type === "routine/RestEnded")).toHaveLength(2);
    const [routine] = await routinesOf(p);
    expect(isPlannedDay(routine as RoutineState, await restsOf(p), TODAY)).toBe(true);
    expect(isPlannedDay(routine as RoutineState, await restsOf(p), "2026-11-24")).toBe(false);
    await expectFoldIsProjection(p);
  });

  test("routine.manage.13: ending an ended rest is as it was, and a rest with no end and no day to ask again is not saved", async () => {
    const p = await person(api, boss, "rm13");
    const id = await make(p, "운동", MON_WED_FRI);
    const noEnd = await rest(p, [id], { from: "2026-11-26" });
    expect(noEnd.status).toBe(400);
    expect(noEnd.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/reviewOn" });
    const backwards = await rest(p, [id], { from: "2026-11-28", to: "2026-11-27" });
    expect(backwards.status).toBe(400);
    expect(await restsOf(p)).toEqual([]);
    const rid = restId();
    setNow(FIXED_NOW - DAY_MS);
    await rest(p, [id], { from: "2026-11-24", to: "2026-11-27", today: "2026-11-24" }, rid);
    setNow(FIXED_NOW);
    await as(api, p.cookie).write("POST", `/v1/rest-periods/${rid}/end`, { today: TODAY });
    const again = await as(api, p.cookie).write("POST", `/v1/rest-periods/${rid}/end`, {
      today: TODAY,
    });
    expect(again.status).toBe(200);
    const unknown = await as(api, p.cookie).write("POST", `/v1/rest-periods/${restId()}/end`, {
      today: TODAY,
    });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("REST_PERIOD_NOT_FOUND");
  });

  test("routine.manage.14: a rest ends today, and resting longer takes a new day to ask again", async () => {
    const p = await person(api, boss, "rm14");
    const id = await make(p, "운동", [0, 1, 2, 3, 4, 5, 6], 9);
    setNow(FIXED_NOW - DAY_MS);
    const rid = restId();
    await rest(p, [id], { from: "2026-11-24", reviewOn: "2026-11-30", today: "2026-11-24" }, rid);
    setNow(FIXED_NOW);
    const longer = await as(api, p.cookie).write("POST", `/v1/rest-periods/${rid}/extend`, {
      reviewOn: "2026-12-10",
      today: TODAY,
    });
    expect(longer.body.data.items[0]).toMatchObject({ reviewOn: "2026-12-10" });
    const ended = await as(api, p.cookie).write("POST", `/v1/rest-periods/${rid}/end`, {
      today: TODAY,
    });
    expect(ended.body.data.items[0]).toMatchObject({ from: "2026-11-24", to: "2026-11-24" });
    const closed = await as(api, p.cookie).write("POST", `/v1/rest-periods/${rid}/extend`, {
      reviewOn: "2026-12-20",
      today: TODAY,
    });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe("REST_PERIOD_CONFLICT");
    await expectFoldIsProjection(p);
  });
});
