import { monthlyRrule } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, MONTH, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

interface Occurrence {
  seriesId: string;
  originalDate: string;
  outcome: string;
  doneOn?: string;
  early?: boolean;
  movedTo?: unknown;
}

const repeat = async (cookie: string, byMonthDay: number, start: string, title = "반복") => {
  const id = `ser_${uuid7()}`;
  const made = await as(api, cookie).write("POST", "/v1/plan-series", {
    id,
    title,
    rrule: monthlyRrule(byMonthDay),
    start,
  });
  expect(made.status).toBe(200);
  return id;
};

const expand = async (cookie: string, from: string, to: string): Promise<Array<Occurrence>> =>
  (await as(api, cookie).query("/v1/plan-series/expand", { from, to })).body.data.items;

const days = (list: ReadonlyArray<Occurrence>) => list.map((each) => each.originalDate);

const act = (cookie: string, id: string, date: string, verb: string, body: unknown = {}) =>
  as(api, cookie).write("POST", `/v1/plan-series/${id}/occurrences/${date}/${verb}`, body);

describe("the rule", () => {
  test("schedule.repeat.01: the 31st lands on the last day of a short month and the last-day rule is stored apart", async () => {
    const p = await person(api, boss, "rp1");
    const thirtyFirst = await repeat(p.cookie, 31, "2026-01-01", "31일");
    const thirtieth = await repeat(p.cookie, 30, "2026-01-01", "30일");
    const last = await repeat(p.cookie, -1, "2026-01-01", "말일");
    const at = async (id: string, from: string, to: string) =>
      days((await expand(p.cookie, from, to)).filter((each) => each.seriesId === id));
    expect(await at(thirtyFirst, "2026-02-01", "2026-02-28")).toEqual(["2026-02-28"]);
    expect(await at(thirtyFirst, "2026-04-01", "2026-04-30")).toEqual(["2026-04-30"]);
    expect(await at(thirtieth, "2026-05-01", "2026-05-31")).toEqual(["2026-05-30"]);
    expect(await at(last, "2026-05-01", "2026-05-31")).toEqual(["2026-05-31"]);
    const stored = await api.db
      .prepare("SELECT title, rrule FROM plan_series WHERE owner = ? ORDER BY title")
      .bind(p.id)
      .all<{ title: string; rrule: string }>();
    expect(stored.results).toEqual([
      { title: "30일", rrule: "FREQ=MONTHLY;BYMONTHDAY=30,-1;BYSETPOS=1" },
      { title: "31일", rrule: "FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1" },
      { title: "말일", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1" },
    ]);
  });

  test("schedule.repeat.02: a repeat with no day chosen is not made", async () => {
    const p = await person(api, boss, "rp2");
    const refused = await as(api, p.cookie).write("POST", "/v1/plan-series", {
      id: `ser_${uuid7()}`,
      title: "고르지 않음",
      start: "2026-11-01",
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("INPUT_INVALID");
    const zero = await as(api, p.cookie).write("POST", "/v1/plan-series", {
      id: `ser_${uuid7()}`,
      title: "영일",
      rrule: monthlyRrule(0),
      start: "2026-11-01",
    });
    expect(zero.status).toBe(400);
    expect((await as(api, p.cookie).get("/v1/plan-series")).body.data.items).toEqual([]);
  });

  test("schedule.repeat.03: before its first day a repeat makes no occurrence", async () => {
    const p = await person(api, boss, "rp3");
    await repeat(p.cookie, 10, "2026-11-10");
    expect(await expand(p.cookie, "2026-10-01", "2026-10-31")).toEqual([]);
    expect(days(await expand(p.cookie, "2026-11-01", "2026-12-31"))).toEqual([
      "2026-11-10",
      "2026-12-10",
    ]);
    const wide = await as(api, p.cookie).query("/v1/plan-series/expand", {
      from: "2000-01-01",
      to: "2026-01-01",
    });
    expect(wide.status).toBe(400);
  });
});

describe("one occurrence", () => {
  test("schedule.repeat.04: done on one occurrence changes that one and no other", async () => {
    const p = await person(api, boss, "rp4");
    const id = await repeat(p.cookie, 10, "2026-10-10");
    const done = await act(p.cookie, id, "2026-11-10", "complete", { today: TODAY });
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({
      originalDate: "2026-11-10",
      outcome: "done",
      doneOn: "2026-11-10",
    });
    const early = await act(p.cookie, id, "2026-12-10", "complete", { today: TODAY });
    expect(early.body.data).toMatchObject({ outcome: "done", doneOn: TODAY, early: true });
    const list = await expand(p.cookie, "2026-10-01", "2026-12-31");
    expect(list.map((each) => [each.originalDate, each.outcome])).toEqual([
      ["2026-10-10", "open"],
      ["2026-11-10", "done"],
      ["2026-12-10", "done"],
    ]);
    const reopened = await act(p.cookie, id, "2026-11-10", "reopen");
    expect(reopened.body.data.outcome).toBe("open");
    expect((await expand(p.cookie, "2026-10-01", "2026-10-31"))[0]?.outcome).toBe("open");
  });

  test("schedule.repeat.05: postponing an occurrence leaves its trace and one plan, the rule stays, and giving it back reopens it", async () => {
    const p = await person(api, boss, "rp5");
    const id = await repeat(p.cookie, 10, "2026-10-10");
    const newId = itemId();
    const moved = await act(p.cookie, id, "2026-11-10", "move", {
      newId,
      to: { kind: "date", on: "2026-11-27" },
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.data.movedTo).toEqual({ kind: "date", on: "2026-11-27" });
    const month = (await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items;
    expect(month).toHaveLength(1);
    expect(month[0]).toMatchObject({
      id: newId,
      movedFrom: { id: `${id}/2026-11-10`, on: "2026-11-10" },
      chainRootOn: "2026-11-10",
    });
    expect((await as(api, p.cookie).get("/v1/plan-series")).body.data.items[0].rrule).toBe(
      "FREQ=MONTHLY;BYMONTHDAY=10",
    );
    const again = await act(p.cookie, id, "2026-11-10", "move", {
      newId: itemId(),
      to: { kind: "someday" },
      today: TODAY,
    });
    expect(again.status).toBe(409);
    const back = await act(p.cookie, id, "2026-11-10", "revert-move", { correction: true });
    expect(back.status).toBe(200);
    expect(back.body.data.movedTo).toBeUndefined();
    expect((await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items).toEqual([]);
  });

  test("schedule.repeat.05: a chain that began on an occurrence is given back from its postponed plan too, unless its end is done", async () => {
    const p = await person(api, boss, "rp5b");
    const id = await repeat(p.cookie, 10, "2026-10-10");
    const first = itemId();
    await act(p.cookie, id, "2026-11-10", "move", {
      newId: first,
      to: { kind: "date", on: "2026-11-26" },
      today: TODAY,
    });
    const second = itemId();
    await as(api, p.cookie).write("POST", `/v1/plan-items/${first}/move`, {
      newId: second,
      to: { kind: "date", on: "2026-11-28" },
      today: TODAY,
    });
    await as(api, p.cookie).write("POST", `/v1/plan-items/${second}/complete`, { today: TODAY });
    const refused = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${first}/revert-move`,
      {},
    );
    expect(refused.status).toBe(409);
    await as(api, p.cookie).write("POST", `/v1/plan-items/${second}/reopen`);
    const given = await as(api, p.cookie).write("POST", `/v1/plan-items/${first}/revert-move`, {});
    expect(given.status).toBe(200);
    const list = await expand(p.cookie, "2026-11-01", "2026-11-30");
    expect(list[0]).toMatchObject({ originalDate: "2026-11-10", outcome: "open" });
    expect(list[0]?.movedTo).toBeUndefined();
  });
});

describe("deleting", () => {
  test("schedule.repeat.06: deleting one day takes that occurrence out and nothing else", async () => {
    const p = await person(api, boss, "rp6");
    const id = await repeat(p.cookie, 10, "2026-10-10");
    const gone = await act(p.cookie, id, "2026-11-10", "exclude");
    expect(gone.status).toBe(200);
    expect(days(await expand(p.cookie, "2026-10-01", "2026-12-31"))).toEqual([
      "2026-10-10",
      "2026-12-10",
    ]);
    expect(
      (await as(api, p.cookie).get("/v1/plan-series")).body.data.items[0].until,
    ).toBeUndefined();
    const again = await act(p.cookie, id, "2026-11-10", "exclude");
    expect(again.status).toBe(404);
  });

  test("schedule.repeat.07: deleting all ends it yesterday; today's occurrence stays when it is done and goes when it is not", async () => {
    const p = await person(api, boss, "rp7");
    const kept = await repeat(p.cookie, 25, "2026-10-25", "함");
    const plain = await repeat(p.cookie, 25, "2026-10-25", "안함");
    await act(p.cookie, kept, TODAY, "complete", { today: TODAY });
    const a = await as(api, p.cookie).write("DELETE", `/v1/plan-series/${kept}`, { today: TODAY });
    const b = await as(api, p.cookie).write("DELETE", `/v1/plan-series/${plain}`, { today: TODAY });
    expect(a.body.data.until).toBe("2026-11-24");
    expect(b.body.data.until).toBe("2026-11-24");
    const list = await expand(p.cookie, "2026-10-01", "2026-12-31");
    expect(
      list.map((each) => [each.seriesId === kept ? "함" : "안함", each.originalDate, each.outcome]),
    ).toEqual([
      ["함", "2026-10-25", "open"],
      ["안함", "2026-10-25", "open"],
      ["함", "2026-11-25", "done"],
    ]);
  });

  test("schedule.repeat.10: after a repeat ends, a day nobody touched is not an occurrence", async () => {
    const p = await person(api, boss, "rp10");
    const id = await repeat(p.cookie, 25, "2026-10-25");
    await as(api, p.cookie).write("DELETE", `/v1/plan-series/${id}`, { today: TODAY });
    const bodies = {
      complete: { today: TODAY },
      move: { today: TODAY, newId: itemId(), to: { kind: "someday" } },
    };
    for (const [verb, body] of Object.entries(bodies)) {
      const refused = await act(p.cookie, id, "2026-12-25", verb, body);
      expect(refused.status).toBe(404);
      expect(refused.body.error.code).toBe("PLAN_SERIES_NOT_FOUND");
    }
    expect(days(await expand(p.cookie, "2026-11-01", "2026-12-31"))).toEqual([]);
  });

  test("schedule.repeat.11: deleting all keeps an occurrence done ahead of time, by itself", async () => {
    const p = await person(api, boss, "rp11");
    const id = await repeat(p.cookie, 25, "2026-10-25");
    await act(p.cookie, id, "2026-12-25", "complete", { today: TODAY });
    const ended = await as(api, p.cookie).write("DELETE", `/v1/plan-series/${id}`, {
      today: TODAY,
    });
    expect(ended.body.data.until).toBe("2026-11-24");
    expect(
      (await expand(p.cookie, "2026-11-01", "2027-01-31")).map((each) => [
        each.originalDate,
        each.outcome,
        each.early,
      ]),
    ).toEqual([["2026-12-25", "done", true]]);
    const reopened = await act(p.cookie, id, "2026-12-25", "reopen");
    expect(reopened.status).toBe(200);
    expect(await expand(p.cookie, "2026-11-01", "2027-01-31")).toEqual([]);
  });

  test("schedule.repeat.08: deleting a repeat that is already deleted is 404", async () => {
    const p = await person(api, boss, "rp8");
    const id = await repeat(p.cookie, 25, "2026-10-25");
    await as(api, p.cookie).write("DELETE", `/v1/plan-series/${id}`, { today: TODAY });
    const again = await as(api, p.cookie).write("DELETE", `/v1/plan-series/${id}`, {
      today: TODAY,
    });
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("PLAN_SERIES_NOT_FOUND");
  });

  test("schedule.repeat.09: a day the rule does not make is not an occurrence", async () => {
    const p = await person(api, boss, "rp9");
    const id = await repeat(p.cookie, 10, "2026-10-10");
    const none = await act(p.cookie, id, "2026-11-11", "complete", { today: TODAY });
    expect(none.status).toBe(404);
    expect(none.body.error.code).toBe("PLAN_SERIES_NOT_FOUND");
    const other = await act(p.cookie, `ser_${uuid7()}`, "2026-11-10", "complete", { today: TODAY });
    expect(other.status).toBe(404);
    const theirs = await person(api, boss, "rp9b");
    expect((await act(theirs.cookie, id, "2026-11-10", "complete", { today: TODAY })).status).toBe(
      404,
    );
  });
});
