import { type JournalFact, replay } from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { monthOf } from "./insight-support.ts";
import { as, itemId, journalOf, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

type Who = { readonly id: string; readonly cookie: string };

interface Item {
  id: string;
  when?: { kind: string; start?: string; end?: string };
  outcome: string;
  doneOn?: string;
  actual?: { start: string; end: string };
}

const EVENING = { kind: "timed", start: "19:30", end: "21:30" } as const;
const EVENING_ACTUAL = { start: "19:30", end: "21:30" } as const;

const addPlan = async (p: Who, when: unknown, on = TODAY, placement?: unknown) => {
  const id = itemId();
  const made = await as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title: "모임",
    category: "appointment",
    placement: placement ?? { kind: "date", on },
    ...(when === undefined ? {} : { when }),
  });
  expect(made.status).toBe(200);
  return id;
};

const check = (p: Who, id: string) =>
  as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, { today: TODAY });

const record = (p: Who, id: string, start: string, end: string) =>
  as(api, p.cookie).write("POST", `/v1/plan-items/${id}/record-time`, { start, end });

const dayOf = async (p: Who, day = TODAY): Promise<Array<Item>> =>
  (await as(api, p.cookie).query("/v1/plan-items", { where: { on: { $eq: day } } })).body.data
    .items;

const one = async (p: Who, id: string): Promise<Item> => {
  const found = (await dayOf(p)).find((item) => item.id === id);
  if (found === undefined) throw new Error("the plan is not on its day");
  return found;
};

/** Folding the person's journal from its first event gives the rows the projection holds. */
const expectFoldIsProjection = async (p: Who) => {
  const facts = (
    await api.db
      .prepare(
        "SELECT type, subject_kind AS subjectKind, subject_id AS subjectId, occurred_at AS occurredAt, cause, payload FROM journal WHERE owner = ? AND module = 'schedule' ORDER BY seq",
      )
      .bind(p.id)
      .all<{
        type: string;
        subjectKind: string;
        subjectId: string;
        occurredAt: string | null;
        cause: string | null;
        payload: string;
      }>()
  ).results.map((row): JournalFact => ({
    ...row,
    occurredAt: row.occurredAt ?? undefined,
    cause: row.cause ?? undefined,
  }));
  const world = replay(facts);
  if (Result.isFailure(world)) throw new Error(world.failure);
  const items = [...world.success.items.values()]
    .map((item) => ({
      id: item.id,
      actual_start: item.actual?.start ?? null,
      actual_end: item.actual?.end ?? null,
    }))
    .toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const stored = (
    await api.db
      .prepare("SELECT id, actual_start, actual_end FROM plan_items WHERE owner = ? ORDER BY id")
      .bind(p.id)
      .all()
  ).results;
  expect(stored).toEqual(items);
  const overrides = [...world.success.overrides.values()]
    .filter((each) => each.actual !== undefined)
    .map((each) => ({
      original_date: each.originalDate,
      actual_start: each.actual?.start ?? null,
      actual_end: each.actual?.end ?? null,
    }))
    .toSorted((a, b) => (a.original_date < b.original_date ? -1 : 1));
  const storedOverrides = (
    await api.db
      .prepare(
        "SELECT original_date, actual_start, actual_end FROM occurrence_overrides WHERE owner = ? AND actual_start IS NOT NULL ORDER BY original_date",
      )
      .bind(p.id)
      .all()
  ).results;
  expect(storedOverrides).toEqual(overrides);
};

describe("the time a plan really took", () => {
  test("schedule.actual.01: checking a plan at a time writes the time it really took as the time it was planned at, and the plan's own time stays", async () => {
    const p = await person(api, boss, "ac1");
    const id = await addPlan(p, EVENING);
    expect(await one(p, id)).not.toHaveProperty("actual");
    const done = await check(p, id);
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({
      outcome: "done",
      when: EVENING,
      actual: { start: "19:30", end: "21:30" },
    });
    expect(await one(p, id)).toMatchObject({ when: EVENING, actual: EVENING_ACTUAL });
    await expectFoldIsProjection(p);
  });

  test("schedule.actual.02: a plan with no time, over several days, with no end, or on no day has no real time when it is checked", async () => {
    const p = await person(api, boss, "ac2");
    const allDay = await addPlan(p, undefined);
    const span = await addPlan(p, { kind: "span", to: "2026-11-27" });
    const open = await addPlan(p, { kind: "timed", start: "19:30" });
    const todo = (
      await as(api, p.cookie).write("POST", "/v1/plan-items", {
        id: itemId(),
        title: "할 일",
        placement: { kind: "someday" },
      })
    ).body.data.id;
    for (const id of [allDay, span, open]) expect((await check(p, id)).status).toBe(200);
    expect((await dayOf(p)).filter((item) => item.actual !== undefined)).toEqual([]);
    const checked = await as(api, p.cookie).write("POST", `/v1/plan-items/${todo}/complete`, {
      today: TODAY,
    });
    expect(checked.status).toBe(200);
    expect(checked.body.data).not.toHaveProperty("actual");
    // a time with no end can be given its end afterwards
    const given = await record(p, open, "19:30", "20:10");
    expect(given.status).toBe(200);
    expect(given.body.data.actual).toEqual({ start: "19:30", end: "20:10" });
    expect(given.body.data.when).toEqual({ kind: "timed", start: "19:30" });
  });

  test("schedule.actual.03: the end or the start and the end are written again, the planned time stays, and the same time writes nothing", async () => {
    const p = await person(api, boss, "ac3");
    const id = await addPlan(p, EVENING);
    await check(p, id);
    const longer = await record(p, id, "19:30", "22:10");
    expect(longer.status).toBe(200);
    expect(longer.body.data).toMatchObject({
      when: EVENING,
      actual: { start: "19:30", end: "22:10" },
    });
    const later = await record(p, id, "19:45", "22:30");
    expect(later.body.data.actual).toEqual({ start: "19:45", end: "22:30" });
    const before = (await journalOf(api, p.id)).length;
    expect((await record(p, id, "19:45", "22:30")).status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(before);
    expect(await one(p, id)).toMatchObject({
      when: EVENING,
      actual: { start: "19:45", end: "22:30" },
    });
    await expectFoldIsProjection(p);
  });

  test("schedule.actual.04: an end that is not after the start, a time that is not a time, a plan not done, a plan with no time and one that is not there are refused and nothing is written", async () => {
    const p = await person(api, boss, "ac4");
    const done = await addPlan(p, EVENING);
    await check(p, done);
    const open = await addPlan(p, EVENING);
    const allDay = await addPlan(p, undefined);
    await check(p, allDay);
    const before = (await journalOf(api, p.id)).length;
    for (const [start, end] of [
      ["20:00", "20:00"],
      ["21:00", "20:00"],
    ] as const) {
      const backwards = await record(p, done, start, end);
      expect(backwards.status).toBe(400);
      expect(backwards.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/end" });
    }
    for (const [start, end] of [
      ["19:30", "24:00"],
      ["19:30", "25:00"],
      ["7:30", "21:30"],
      ["19:30", "21:61"],
    ] as const) {
      const bad = await record(p, done, start, end);
      expect(bad.status, `${start}-${end}`).toBe(400);
    }
    const notDone = await record(p, open, "19:30", "21:30");
    expect(notDone.status).toBe(400);
    expect(notDone.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/id" });
    const noTime = await record(p, allDay, "19:30", "21:30");
    expect(noTime.status).toBe(400);
    expect(noTime.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/id" });
    expect((await record(p, itemId(), "19:30", "21:30")).status).toBe(404);
    expect((await journalOf(api, p.id)).length).toBe(before);
  });

  test("schedule.actual.05: a plan with no end that is checked and given its end now is done with the time it took", async () => {
    const p = await person(api, boss, "ac5");
    const id = await addPlan(p, { kind: "timed", start: "20:00" });
    expect((await check(p, id)).status).toBe(200);
    const now = await record(p, id, "20:00", "21:05");
    expect(now.status).toBe(200);
    expect(await one(p, id)).toMatchObject({
      outcome: "done",
      when: { kind: "timed", start: "20:00" },
      actual: { start: "20:00", end: "21:05" },
    });
  });

  test("schedule.actual.06: unchecking a plan takes its real time away and the planned time stays, and checking it again starts from the planned time", async () => {
    const p = await person(api, boss, "ac6");
    const id = await addPlan(p, EVENING);
    await check(p, id);
    await record(p, id, "19:30", "22:10");
    const reopened = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/reopen`, {});
    expect(reopened.status).toBe(200);
    expect(reopened.body.data).toMatchObject({ outcome: "open", when: EVENING });
    expect(reopened.body.data).not.toHaveProperty("actual");
    expect(await one(p, id)).not.toHaveProperty("actual");
    // reopening what is open and writing the time of what is not done are refused or nothing
    expect((await record(p, id, "19:30", "22:10")).status).toBe(400);
    const again = await check(p, id);
    expect(again.body.data.actual).toEqual({ start: "19:30", end: "21:30" });
    await expectFoldIsProjection(p);
  });

  test("schedule.actual.07: writing the real time changes none of the month's numbers", async () => {
    const p = await person(api, boss, "ac7");
    const a = await addPlan(p, EVENING);
    const b = await addPlan(p, EVENING);
    await addPlan(p, EVENING);
    await check(p, a);
    await check(p, b);
    const before = await monthOf(api, p, "2026-11");
    expect(before).toMatchObject({ planned: 3, done: 2, open: 1 });
    await record(p, a, "19:30", "23:50");
    await record(p, b, "08:00", "08:15");
    expect(await monthOf(api, p, "2026-11")).toEqual(before);
  });

  test("schedule.actual.08: each day of a repeat has a real time of its own, written when it is checked and taken away when it is unchecked", async () => {
    const p = await person(api, boss, "ac8");
    const series = `ser_${uuid7()}`;
    const made = await as(api, p.cookie).write("POST", "/v1/plan-series", {
      id: series,
      title: "정기 모임",
      category: "appointment",
      rrule: "FREQ=WEEKLY;BYDAY=MO",
      start: "2026-11-16",
      when: EVENING,
    });
    expect(made.status).toBe(200);
    const day = <const Verb extends string>(date: string, verb: Verb, body: unknown = {}) =>
      as(api, p.cookie).write(
        "POST",
        `/v1/plan-series/${series}/occurrences/${date}/${verb}`,
        body,
      );
    const expand = async () =>
      (
        await as(api, p.cookie).query("/v1/plan-series/expand", {
          from: "2026-11-16",
          to: "2026-11-30",
        })
      ).body.data.items as Array<{
        originalDate: string;
        when?: unknown;
        actual?: { start: string; end: string };
      }>;
    // a day that is not done has no real time, and one cannot be written
    const early = await day("2026-11-16", "record-time", { start: "19:30", end: "21:30" });
    expect(early.status).toBe(400);
    expect(early.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/id" });
    expect((await day("2026-11-16", "complete", { today: TODAY })).body.data.actual).toEqual({
      start: "19:30",
      end: "21:30",
    });
    await day("2026-11-23", "complete", { today: TODAY });
    const changed = await day("2026-11-23", "record-time", { start: "19:30", end: "22:20" });
    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({
      when: EVENING,
      actual: { start: "19:30", end: "22:20" },
    });
    expect((await expand()).map((each) => each.actual?.end)).toEqual(["21:30", "22:20", undefined]);
    const backwards = await day("2026-11-23", "record-time", { start: "22:00", end: "21:00" });
    expect(backwards.status).toBe(400);
    expect(backwards.body.error.field).toBe("/end");
    await day("2026-11-23", "reopen");
    expect((await expand()).map((each) => each.actual?.end)).toEqual([
      "21:30",
      undefined,
      undefined,
    ]);
    // a day of a repeat that is all day for that day alone has no real time
    const allDay = await as(api, p.cookie).write(
      "PATCH",
      `/v1/plan-series/${series}/occurrences/2026-11-30`,
      { when: { kind: "allDay" } },
    );
    expect(allDay.status).toBe(200);
    const checked = await day("2026-11-30", "complete", { today: TODAY });
    expect(checked.body.data).not.toHaveProperty("actual");
    expect((await day("2026-11-30", "record-time", { start: "19:30", end: "21:30" })).status).toBe(
      400,
    );
    await expectFoldIsProjection(p);
  });
});
