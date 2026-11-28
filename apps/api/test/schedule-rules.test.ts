import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

type Who = Awaited<ReturnType<typeof person>>;

interface Made {
  seriesId: string;
  originalDate: string;
  title: string;
  rrule: string;
  when?: { kind: string; start: string; end?: string };
  memo?: string;
  outcome: string;
  doneOn?: string;
  movedTo?: unknown;
}

const seriesId = (): string => `ser_${uuid7()}`;

const start = (p: Who, body: Record<string, unknown>) =>
  as(api, p.cookie).write("POST", "/v1/plan-series", { id: seriesId(), title: "반복", ...body });

const made = async (p: Who, body: Record<string, unknown>): Promise<string> => {
  const id = seriesId();
  const got = await as(api, p.cookie).write("POST", "/v1/plan-series", {
    id,
    title: "반복",
    ...body,
  });
  expect(got.status).toBe(200);
  return id;
};

const expand = async (p: Who, from: string, to: string): Promise<Array<Made>> =>
  (await as(api, p.cookie).query("/v1/plan-series/expand", { from, to })).body.data.items;

const daysOf = (list: ReadonlyArray<Made>, id?: string): Array<string> =>
  list.filter((each) => id === undefined || each.seriesId === id).map((each) => each.originalDate);

const revise = (p: Who, id: string, body: Record<string, unknown>) =>
  as(api, p.cookie).write("PATCH", `/v1/plan-series/${id}`, body);

const remove = (p: Who, id: string, body: Record<string, unknown>) =>
  as(api, p.cookie).write("DELETE", `/v1/plan-series/${id}`, body);

const act = (p: Who, id: string, date: string, verb: string, body: unknown = {}) =>
  as(api, p.cookie).write("POST", `/v1/plan-series/${id}/occurrences/${date}/${verb}`, body);

const WEEKLY = "FREQ=WEEKLY;BYDAY=TH";
const EVENING = { kind: "timed", start: "19:30" } as const;

describe("the rule of a repeat", () => {
  test("schedule.rule.01: made on 11/28 as the second Saturday of every month, the first occurrence is 12/12", async () => {
    const p = await person(api, boss, "rr01");
    const got = await start(p, {
      title: "독서 모임",
      rrule: "FREQ=MONTHLY;BYDAY=2SA",
      start: "2026-11-28",
    });
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({ rrule: "FREQ=MONTHLY;BYDAY=2SA", start: "2026-11-28" });
    const list = await expand(p, "2026-11-01", "2027-03-31");
    expect(daysOf(list)).toEqual(["2026-12-12", "2027-01-09", "2027-02-13", "2027-03-13"]);
    expect(list[0]).toMatchObject({ title: "독서 모임", rrule: "FREQ=MONTHLY;BYDAY=2SA" });
    // the rule is kept as its one text, whatever order it was written in
    const other = await start(p, {
      rrule: "BYDAY=TU,TH;INTERVAL=2;FREQ=WEEKLY",
      start: "2026-12-01",
    });
    expect(other.body.data.rrule).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH");
  });

  test("schedule.rule.02: a rule with no weekday, a fifth weekday or a part nobody reads is refused with the reason", async () => {
    const p = await person(api, boss, "rr02");
    const cases: Array<[string, string]> = [
      ["FREQ=WEEKLY", "weekday"],
      ["FREQ=MONTHLY;BYDAY=5MO", "fifth"],
      ["FREQ=DAILY;BYHOUR=9", "BYHOUR"],
      ["FREQ=HOURLY", "FREQ"],
      ["every week", "KEY=VALUE"],
    ];
    for (const [rrule, reason] of cases) {
      const refused = await start(p, { rrule, start: "2026-11-28" });
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
      expect(JSON.stringify(refused.body.error)).toContain(reason);
    }
    expect(await expand(p, "2026-11-01", "2027-11-30")).toEqual([]);
  });

  test("schedule.rule.03: the 31st is on the last day of a short month, the last day is every month's, and the 30th keeps its day", async () => {
    const p = await person(api, boss, "rr03");
    const thirtyFirst = await made(p, {
      rrule: "FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1",
      start: "2026-01-31",
    });
    const thirtieth = await made(p, {
      rrule: "FREQ=MONTHLY;BYMONTHDAY=30,-1;BYSETPOS=1",
      start: "2026-01-30",
    });
    const last = await made(p, { rrule: "FREQ=MONTHLY;BYMONTHDAY=-1", start: "2026-01-31" });
    const list = await expand(p, "2026-02-01", "2026-06-30");
    expect(daysOf(list, thirtyFirst)).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
      "2026-06-30",
    ]);
    expect(daysOf(list, thirtieth)).toEqual([
      "2026-02-28",
      "2026-03-30",
      "2026-04-30",
      "2026-05-30",
      "2026-06-30",
    ]);
    expect(daysOf(list, last)).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
      "2026-06-30",
    ]);
  });

  test("schedule.rule.04: a rule that would lose a month is refused, and the one that does not has an occurrence in all twelve", async () => {
    const p = await person(api, boss, "rr04");
    const refused = await start(p, { rrule: "FREQ=MONTHLY;BYMONTHDAY=31", start: "2026-01-31" });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("INPUT_INVALID");
    expect(JSON.stringify(refused.body.error)).toContain("BYMONTHDAY=31,-1;BYSETPOS=1");
    const id = await made(p, {
      rrule: "FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1",
      start: "2026-01-31",
    });
    const year = daysOf(await expand(p, "2026-01-01", "2026-12-31"), id);
    expect(year).toHaveLength(12);
    expect(new Set(year.map((day) => day.slice(0, 7))).size).toBe(12);
  });
});

describe("the end of a repeat", () => {
  test("schedule.rule.05: an end by count 3 is three occurrences, and an end by a day has that day last", async () => {
    const p = await person(api, boss, "rr05");
    const counted = await made(p, { rrule: "FREQ=WEEKLY;BYDAY=SA;COUNT=3", start: "2026-11-28" });
    const until = await made(p, { rrule: "FREQ=DAILY;UNTIL=20261203", start: "2026-11-30" });
    const list = await expand(p, "2026-11-01", "2027-11-30");
    expect(daysOf(list, counted)).toEqual(["2026-11-28", "2026-12-05", "2026-12-12"]);
    expect(daysOf(list, until)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"]);
  });

  test("schedule.rule.06: an end before the start, a count of 0, or both ends are refused", async () => {
    const p = await person(api, boss, "rr06");
    for (const rrule of [
      "FREQ=WEEKLY;BYDAY=SA;UNTIL=20261101",
      "FREQ=DAILY;COUNT=0",
      "FREQ=DAILY;COUNT=3;UNTIL=20261231",
    ]) {
      const refused = await start(p, { rrule, start: "2026-11-28" });
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
    }
    expect(
      (await as(api, p.cookie).query("/v1/plan-series", {})).body.data.items as Array<unknown>,
    ).toHaveLength(0);
  });
});

describe("a plan made to repeat", () => {
  const plan = async (p: Who, body: Record<string, unknown>) => {
    const id = itemId();
    const got = await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id,
      title: "독서 모임",
      placement: { kind: "date", on: "2026-11-26" },
      ...body,
    });
    expect(got.status).toBe(200);
    return id;
  };
  const repeat = (p: Who, id: string, rrule = "FREQ=MONTHLY;BYDAY=-1TH", into = seriesId()) =>
    as(api, p.cookie).write("POST", `/v1/plan-items/${id}/repeat`, { seriesId: into, rrule });
  const plans = async (p: Who) =>
    (await as(api, p.cookie).query("/v1/plan-items", {})).body.data.items as Array<{ id: string }>;

  test("schedule.rule.07: the plan's day is the first occurrence, and its title, time and memo are the repeat's", async () => {
    const p = await person(api, boss, "rr07");
    const id = await plan(p, { when: EVENING, memo: "합정 책방" });
    const into = seriesId();
    const got = await repeat(p, id, "FREQ=MONTHLY;BYDAY=-1TH", into);
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({
      id: into,
      title: "독서 모임",
      start: "2026-11-26",
      when: EVENING,
      memo: "합정 책방",
    });
    expect(await plans(p)).toEqual([]);
    const list = await expand(p, "2026-11-01", "2027-01-31");
    expect(daysOf(list)).toEqual(["2026-11-26", "2026-12-31", "2027-01-28"]);
    expect(list[0]).toMatchObject({ when: EVENING, memo: "합정 책방", outcome: "open" });
  });

  test("schedule.rule.08: what was done stays done on the first occurrence; a postponed plan, a plan over several days and a someday plan do not repeat", async () => {
    const p = await person(api, boss, "rr08");
    const doneId = await plan(p, {});
    expect(
      (
        await as(api, p.cookie).write("POST", `/v1/plan-items/${doneId}/complete`, {
          today: TODAY,
        })
      ).status,
    ).toBe(200);
    const into = seriesId();
    expect((await repeat(p, doneId, "FREQ=WEEKLY;BYDAY=TH", into)).status).toBe(200);
    const first = (await expand(p, "2026-11-26", "2026-11-26"))[0];
    expect(first).toMatchObject({ seriesId: into, originalDate: "2026-11-26", outcome: "done" });
    // the others are refused, and stay what they were
    const moved = await plan(p, { placement: { kind: "date", on: "2026-11-27" } });
    await as(api, p.cookie).write("POST", `/v1/plan-items/${moved}/move`, {
      newId: itemId(),
      to: { kind: "date", on: "2026-11-28" },
      today: TODAY,
    });
    const span = await plan(p, {
      placement: { kind: "date", on: "2026-12-01" },
      when: { kind: "span", to: "2026-12-03" },
    });
    const someday = await plan(p, { placement: { kind: "someday" } });
    expect((await repeat(p, moved)).status).toBe(409);
    expect((await repeat(p, span)).status).toBe(400);
    expect((await repeat(p, someday)).status).toBe(400);
    expect((await repeat(p, doneId, "FREQ=WEEKLY")).status).toBe(400);
    const ids = (await plans(p)).map((each) => each.id);
    expect(ids).toEqual(expect.arrayContaining([moved, span, someday]));
    expect(ids).not.toContain(doneId);
  });
});

describe("the range of a change", () => {
  test("schedule.rule.09: from the third occurrence the time is another, the ones before are as they were", async () => {
    const p = await person(api, boss, "rr09");
    const id = await made(p, { rrule: WEEKLY, start: "2026-12-03", when: EVENING });
    const got = await revise(p, id, {
      scope: "following",
      from: "2026-12-17",
      when: { kind: "timed", start: "20:00" },
    });
    expect(got.status).toBe(200);
    expect(got.body.data.later).toHaveLength(1);
    expect(got.body.data.when).toEqual(EVENING);
    const list = await expand(p, "2026-12-01", "2027-01-08");
    expect(list.map((each) => [each.originalDate, each.when?.start])).toEqual([
      ["2026-12-03", "19:30"],
      ["2026-12-10", "19:30"],
      ["2026-12-17", "20:00"],
      ["2026-12-24", "20:00"],
      ["2026-12-31", "20:00"],
      ["2027-01-07", "20:00"],
    ]);
    // a later change from an earlier day takes the stretches after it with it
    const again = await revise(p, id, {
      scope: "following",
      from: "2026-12-10",
      title: "바뀐 이름",
    });
    expect(again.body.data.later).toHaveLength(1);
    const titles = (await expand(p, "2026-12-03", "2026-12-24")).map((each) => each.title);
    expect(titles).toEqual(["반복", "바뀐 이름", "바뀐 이름", "바뀐 이름"]);
  });

  test("schedule.rule.10: for all of it the rule is another, and a day that was done stays though the new rule does not make it", async () => {
    const p = await person(api, boss, "rr10");
    const id = await made(p, { rrule: WEEKLY, start: "2026-12-03" });
    expect((await act(p, id, "2026-12-10", "complete", { today: TODAY })).status).toBe(200);
    const got = await revise(p, id, {
      scope: "all",
      rrule: "FREQ=WEEKLY;BYDAY=MO",
      title: "월요일 반복",
    });
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO", title: "월요일 반복" });
    const list = await expand(p, "2026-12-01", "2026-12-31");
    expect(daysOf(list)).toEqual([
      "2026-12-07",
      "2026-12-10",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
    expect(list.find((each) => each.originalDate === "2026-12-10")).toMatchObject({
      outcome: "done",
      title: "월요일 반복",
    });
  });

  test("schedule.rule.11: what was recorded stays whichever range deletes; a day that is no occurrence is 404 and one with no day is 400", async () => {
    const p = await person(api, boss, "rr11");
    const all = await made(p, { rrule: WEEKLY, start: "2026-12-03" });
    const rest = await made(p, { rrule: WEEKLY, start: "2026-12-03" });
    for (const id of [all, rest]) await act(p, id, "2026-12-03", "complete", { today: TODAY });
    expect((await remove(p, all, { today: TODAY, scope: "all" })).status).toBe(200);
    expect(
      (await remove(p, rest, { today: TODAY, scope: "following", from: "2026-12-10" })).status,
    ).toBe(200);
    const list = await expand(p, "2026-12-01", "2027-01-31");
    expect(daysOf(list, all)).toEqual(["2026-12-03"]);
    expect(daysOf(list, rest)).toEqual(["2026-12-03"]);
    expect(list.every((each) => each.outcome === "done")).toBe(true);
    const live = await made(p, { rrule: WEEKLY, start: "2027-02-04" });
    const noDay = await revise(p, live, { scope: "following", title: "x" });
    expect(noDay.status).toBe(400);
    expect(noDay.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/from" });
    const notMade = await revise(p, live, { scope: "following", from: "2027-02-05", title: "x" });
    expect(notMade.status).toBe(404);
    expect(notMade.body.error.code).toBe("PLAN_SERIES_NOT_FOUND");
    expect((await expand(p, "2027-02-01", "2027-02-28")).map((each) => each.title)).toEqual([
      "반복",
      "반복",
      "반복",
      "반복",
    ]);
  });

  test("schedule.rule.12: changed for one occurrence only, only that one is another; deleted for one, only that one is gone", async () => {
    const p = await person(api, boss, "rr12");
    const id = await made(p, { rrule: WEEKLY, start: "2026-12-03", when: EVENING, memo: "처음" });
    const changed = await as(api, p.cookie).write(
      "PATCH",
      `/v1/plan-series/${id}/occurrences/2026-12-10`,
      { title: "이날만", when: { kind: "allDay" }, memo: "" },
    );
    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({ title: "이날만" });
    expect(changed.body.data).not.toHaveProperty("when");
    expect(changed.body.data).not.toHaveProperty("memo");
    expect((await act(p, id, "2026-12-17", "exclude")).status).toBe(200);
    const list = await expand(p, "2026-12-03", "2026-12-24");
    expect(
      list.map((each) => [each.originalDate, each.title, each.when?.start, each.memo]),
    ).toEqual([
      ["2026-12-03", "반복", "19:30", "처음"],
      ["2026-12-10", "이날만", undefined, undefined],
      ["2026-12-24", "반복", "19:30", "처음"],
    ]);
    const none = await as(api, p.cookie).write(
      "PATCH",
      `/v1/plan-series/${id}/occurrences/2026-12-17`,
      { title: "지운 날" },
    );
    expect(none.status).toBe(404);
  });
});

describe("one occurrence", () => {
  test("schedule.rule.13: done for one occurrence or postponed, the others are as they were, and the postponed one is a plan of its own", async () => {
    const p = await person(api, boss, "rr13");
    const id = await made(p, { rrule: WEEKLY, start: "2026-12-03", when: EVENING, memo: "합정" });
    expect((await act(p, id, "2026-12-10", "complete", { today: TODAY })).status).toBe(200);
    const newId = itemId();
    const moved = await act(p, id, "2026-12-17", "move", {
      newId,
      to: { kind: "date", on: "2026-12-18" },
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    const list = await expand(p, "2026-12-03", "2026-12-31");
    expect(
      list.map((each) => [each.originalDate, each.outcome, each.movedTo !== undefined]),
    ).toEqual([
      ["2026-12-03", "open", false],
      ["2026-12-10", "done", false],
      ["2026-12-17", "open", true],
      ["2026-12-24", "open", false],
      ["2026-12-31", "open", false],
    ]);
    const plans = (await as(api, p.cookie).query("/v1/plan-items", {})).body.data.items as Array<{
      id: string;
      title: string;
      when?: unknown;
      memo?: string;
      movedFrom?: unknown;
    }>;
    const independent = plans.find((each) => each.id === newId);
    expect(independent).toMatchObject({ title: "반복", when: EVENING, memo: "합정" });
    expect(independent?.movedFrom).toBeDefined();
  });

  test("schedule.rule.14: a day the rule does not make, or one taken out, cannot be done and leaves no record", async () => {
    const p = await person(api, boss, "rr14");
    const id = await made(p, { rrule: WEEKLY, start: "2026-12-03" });
    expect((await act(p, id, "2026-12-10", "exclude")).status).toBe(200);
    for (const date of ["2026-12-04", "2026-12-10"]) {
      const refused = await act(p, id, date, "complete", { today: TODAY });
      expect(refused.status).toBe(404);
      expect(refused.body.error.code).toBe("PLAN_SERIES_NOT_FOUND");
    }
    const rows = await api.db
      .prepare(
        "SELECT original_date, outcome FROM occurrence_overrides WHERE owner = ? ORDER BY original_date",
      )
      .bind(p.id)
      .all<{ original_date: string; outcome: string | null }>();
    expect(rows.results).toEqual([{ original_date: "2026-12-10", outcome: null }]);
  });
});
