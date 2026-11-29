import { monthlyRrule } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { atDay, complete, insights, monthOf, plan, postpone } from "./insight-support.ts";
import { cleanJpeg, photoId, upload } from "./record-support.ts";
import { as, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const day = (n: number): string => `2026-11-${String(n).padStart(2, "0")}`;

describe("the numbers of a month", () => {
  test("insight.banner.01: twelve plans of which ten are done, two taken up again and two bonuses say so", async () => {
    const p = await person(api, boss, "ib1");
    for (let n = 2; n <= 9; n += 1) await complete(api, p, await plan(api, p, day(n)));
    await plan(api, p, day(10));
    await plan(api, p, day(11));
    // two plans postponed on the 3rd to the 12th and 13th, and done: counted where they ended, and taken up again
    for (const to of [day(12), day(13)]) {
      const id = await plan(api, p, day(3));
      const moved = await atDay(day(3), () => postpone(api, p, id, to, day(3)));
      await complete(api, p, moved.body.data.id);
    }
    // two plans for later days done today: bonuses, in no denominator
    for (const n of [28, 29]) await complete(api, p, await plan(api, p, day(n)));
    // a routine with no weekday stuck on a day: no acorn, a routine's sticker is never one (D68)
    const routine = `rtn_${(await as(api, p.cookie).write("POST", "/v1/routines", { id: `rtn_${"0193a1b2-0000-7000-8000-000000000001"}`, name: "산책", color: "green", days: [], today: TODAY })).body.data.id.slice(4)}`;
    const stuck = await as(api, p.cookie).write("POST", "/v1/stickers", {
      id: "stk_0193a1b2-0000-7000-8000-000000000001",
      routineId: routine,
      on: TODAY,
      today: TODAY,
    });
    expect(stuck.status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toEqual({
      month: "2026-11",
      asOf: TODAY,
      planned: 12,
      done: 10,
      open: 2,
      recovered: 2,
      bonus: 2,
      todos: 0,
    });
  });

  test("routine.anyday.22: the days a routine was done are in no plan number and no acorn", async () => {
    const p = await person(api, boss, "ra22");
    for (let n = 2; n <= 12; n += 1) await plan(api, p, day(n));
    await complete(api, p, await plan(api, p, day(29)));
    const before = await monthOf(api, p, "2026-11");
    const walk = `rtn_${uuid7()}`;
    const made = await as(api, p.cookie).write("POST", "/v1/routines", {
      id: walk,
      name: "산책",
      color: "blue",
      days: [],
      today: TODAY,
    });
    expect(made.status).toBe(200);
    for (const on of ["2026-11-03", "2026-11-10", TODAY]) {
      const stuck = await as(api, p.cookie).write("POST", "/v1/stickers", {
        id: `stk_${uuid7()}`,
        routineId: walk,
        on,
        today: TODAY,
      });
      expect(stuck.status).toBe(200);
    }
    expect(await monthOf(api, p, "2026-11")).toEqual(before);
    expect(before).toMatchObject({ planned: 11, bonus: 1 });
  });

  test("insight.banner.02: a plan of today that is not done is in the plans and a plan of tomorrow is not", async () => {
    const p = await person(api, boss, "ib2");
    await plan(api, p, TODAY);
    await plan(api, p, "2026-11-26");
    expect(await monthOf(api, p, "2026-11")).toMatchObject({ planned: 1, done: 0, open: 1 });
    // the same month read as of the end of it counts both: the numbers are as of a day
    const later = await insights(api, p, {
      month: { $eq: "2026-11" },
      asOf: { $eq: "2026-11-26" },
    });
    expect(later.status).toBe(200);
    expect(later.body.data.items[0]).toMatchObject({ asOf: "2026-11-26", planned: 2, open: 2 });
  });

  test("insight.banner.03: a plan of the 31st marked on the 1st is of the month it was done in", async () => {
    const p = await person(api, boss, "ib3");
    const id = await plan(api, p, "2026-10-31");
    await complete(api, p, id);
    const got = await insights(api, p, { month: { $in: ["2026-10", "2026-11"] } });
    expect(got.body.data.items).toMatchObject([
      { month: "2026-10", planned: 1, done: 1 },
      { month: "2026-11", planned: 0, done: 0 },
    ]);
  });

  test("insight.banner.04: no day, a clock a day off, a wrong month, an open range and an unknown field are not read", async () => {
    const p = await person(api, boss, "ib4");
    const read = (where: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
      as(api, p.cookie).query("/v1/insights", { where, ...extra });
    const none = await read({ month: { $eq: "2026-11" } });
    expect(none.status).toBe(422);
    expect(none.body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/asOf" });
    const off = await read({ month: { $eq: "2026-11" }, asOf: { $eq: "2026-11-28" } });
    expect(off.status).toBe(400);
    expect(off.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/where/asOf" });
    const wrong = await read({ month: { $eq: "2026-13" }, asOf: { $eq: TODAY } });
    expect(wrong.body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/month" });
    const open = await read({ month: { $gte: "2026-01" }, asOf: { $eq: TODAY } });
    expect(open.body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/month" });
    const wide = await read({ month: { $gte: "2020-01", $lte: "2026-11" }, asOf: { $eq: TODAY } });
    expect(wide.body.error.field).toBe("/where/month");
    const unknown = await read({ percent: { $gt: 1 }, asOf: { $eq: TODAY } });
    expect(unknown.body.error.code).toBe("QUERY_INVALID");
    const include = await read(
      { month: { $eq: "2026-11" }, asOf: { $eq: TODAY } },
      { include: ["verdict"] },
    );
    expect(include.body.error).toMatchObject({ code: "QUERY_INVALID", field: "/include" });
    const anonymous = await as(api).query("/v1/insights", {
      where: { month: "2026-11", asOf: TODAY },
    });
    expect(anonymous.status).toBe(401);
  });

  test("insight.banner.05: a plan postponed and done before its new day is taken up again and a bonus, and not one of the plans", async () => {
    const p = await person(api, boss, "ib5");
    const first = await plan(api, p, day(10));
    const moved = await atDay(day(5), () => postpone(api, p, first, day(28), day(5)));
    expect(moved.status).toBe(200);
    const done = await complete(api, p, moved.body.data.id);
    expect(done.body.data).toMatchObject({ early: true, doneOn: TODAY });
    expect(await monthOf(api, p, "2026-11")).toMatchObject({
      planned: 0,
      done: 0,
      open: 0,
      recovered: 1,
      bonus: 1,
    });
  });

  test("insight.banner.06: the occurrences of a repeat are plans of their days", async () => {
    const p = await person(api, boss, "ib6");
    const made = async (byMonthDay: number, start: string) => {
      const id = `ser_0193a1b2-0000-7000-8000-0000000000${String(byMonthDay).padStart(2, "0")}`;
      const got = await as(api, p.cookie).write("POST", "/v1/plan-series", {
        id,
        title: "반복",
        rrule: monthlyRrule(byMonthDay),
        start,
      });
      expect(got.status).toBe(200);
      return id;
    };
    const tenth = await made(10, "2026-10-01");
    await made(20, "2026-11-01");
    const done = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-series/${tenth}/occurrences/2026-11-10/complete`,
      { today: TODAY },
    );
    expect(done.status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toMatchObject({
      planned: 2,
      done: 1,
      open: 1,
      bonus: 0,
    });
    expect(await monthOf(api, p, "2026-10")).toMatchObject({ planned: 1, done: 0, open: 1 });
  });

  test("insight.banner.07: a month with nothing in it is zeros, and the answer holds counts and nothing that judges", async () => {
    const p = await person(api, boss, "ib7");
    const empty = await monthOf(api, p, "2026-03");
    expect(empty).toEqual({
      month: "2026-03",
      asOf: TODAY,
      planned: 0,
      done: 0,
      open: 0,
      recovered: 0,
      bonus: 0,
      todos: 0,
    });
    const full = await monthOf(api, p, "2026-11", ["routines", "moods", "photos", "moments"]);
    expect(Object.keys(full).toSorted()).toEqual(
      [
        "asOf",
        "bonus",
        "done",
        "recovered",
        "month",
        "moods",
        "moments",
        "open",
        "photos",
        "planned",
        "routines",
        "todos",
      ].toSorted(),
    );
  });

  test("insight.banner.08: the month's page gives the latest three photos, the latest day first", async () => {
    const p = await person(api, boss, "ib8");
    const days = ["2026-11-02", "2026-11-02", "2026-11-10", "2026-11-18", "2026-11-20"];
    const ids: Array<string> = [];
    for (const on of days) {
      const id = photoId();
      expect((await upload(api, p.cookie, id, { image: cleanJpeg() })).status).toBe(200);
      const put = await as(api, p.cookie).write("POST", `/v1/photos/${id}/attach`, {
        day: on,
        today: TODAY,
      });
      expect(put.status).toBe(200);
      ids.push(id);
    }
    const page = await monthOf(api, p, "2026-11", ["photos"]);
    expect(page.photos).toEqual([
      { id: ids[4], day: "2026-11-20" },
      { id: ids[3], day: "2026-11-18" },
      { id: ids[2], day: "2026-11-10" },
    ]);
    expect((await monthOf(api, p, "2026-10", ["photos"])).photos).toEqual([]);
  });

  test("insight.banner.09: an occurrence done before its day is a bonus even after the repeat ended", async () => {
    const p = await person(api, boss, "ib9");
    const id = "ser_0193a1b2-0000-7000-8000-000000000026";
    await as(api, p.cookie).write("POST", "/v1/plan-series", {
      id,
      title: "반복",
      rrule: monthlyRrule(26),
      start: "2026-10-01",
    });
    const early = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-series/${id}/occurrences/2026-11-26/complete`,
      { today: TODAY },
    );
    expect(early.status).toBe(200);
    await as(api, p.cookie).write("DELETE", `/v1/plan-series/${id}`, { today: TODAY });
    expect(await monthOf(api, p, "2026-11")).toMatchObject({ bonus: 1 });
  });
});
