import { CONTRACT_VERSION, MIN_CLIENT_CONTRACT } from "@nabom/contract";
import { type JournalFact, replay } from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { atDay, insights, type Who } from "./insight-support.ts";
import { as, itemId, journalOf, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, {
    id: "usr_boss",
    email: "boss@example.com",
  });
});
afterAll(async () => {
  await api.close();
});

const make = (p: Who, body: Record<string, unknown>) =>
  as(api, p.cookie).write("POST", "/v1/plan-items", { id: itemId(), ...body });

const on = (day: string) => ({ kind: "date", on: day }) as const;

const change = (p: Who, id: string, body: Record<string, unknown>, headers = {}) =>
  as(api, p.cookie, headers).write("PATCH", `/v1/plan-items/${id}`, body);

interface Row {
  id: string;
  title: string;
  placement: { kind: string; on?: string };
  when?: { kind: string; start?: string; end?: string; to?: string };
  memo?: string;
  outcome: string;
  doneOn?: string;
  early?: boolean;
  movedTo?: unknown;
  movedFrom?: unknown;
}

const listed = async (p: Who, where: Record<string, unknown> = {}): Promise<Array<Row>> =>
  (await as(api, p.cookie).query("/v1/plan-items", { where })).body.data.items;

const noPlans = (p: Who) => listed(p).then((rows) => rows.length);

/** The rows the journal makes when folded must be the rows the store keeps: the new columns too. */
const sameAsJournal = async (p: Who) => {
  const facts = (
    await api.db
      .prepare(
        "SELECT type, subject_kind AS subjectKind, subject_id AS subjectId, occurred_at AS occurredAt, cause, payload FROM journal WHERE owner = ? ORDER BY seq",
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
  const folded = [...world.success.items.values()]
    .map((item) => ({
      id: item.id,
      on: item.placement.kind === "date" ? item.placement.on : null,
      when_kind: item.when?.kind ?? null,
      start_time: item.when?.kind === "timed" ? item.when.start : null,
      end_time: item.when?.kind === "timed" ? (item.when.end ?? null) : null,
      end_on: item.when?.kind === "span" ? item.when.to : null,
      memo: item.memo ?? null,
    }))
    .toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const stored = (
    await api.db
      .prepare(
        'SELECT id, "on", when_kind, start_time, end_time, end_on, memo FROM plan_items WHERE owner = ? ORDER BY id',
      )
      .bind(p.id)
      .all()
  ).results;
  expect(stored).toEqual(folded);
};

describe("the time of a plan", () => {
  test("schedule.time.01: a title alone writes an all-day plan with no time and no memo", async () => {
    const p = await person(api, boss, "time01");
    const made = await make(p, { title: "산책", placement: on("2026-11-26") });
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({ title: "산책", placement: on("2026-11-26") });
    expect(made.body.data).not.toHaveProperty("when");
    expect(made.body.data).not.toHaveProperty("memo");
    const [row] = await listed(p);
    expect(row).not.toHaveProperty("when");
    await sameAsJournal(p);
  });

  test("schedule.time.02: a blank title is refused and nothing is written", async () => {
    const p = await person(api, boss, "time02");
    for (const title of ["", "   "]) {
      const refused = await make(p, { title, placement: on("2026-11-26") });
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
    }
    expect(await noPlans(p)).toBe(0);
  });

  test("schedule.time.03: changing the title leaves the time, the days, the memo and the day as they were", async () => {
    const p = await person(api, boss, "time03");
    const made = await make(p, {
      title: "독서 모임",
      placement: on("2026-11-26"),
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
    });
    const id: string = made.body.data.id;
    const changed = await change(p, id, { title: "독서 모임 (시집)" });
    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({
      title: "독서 모임 (시집)",
      placement: on("2026-11-26"),
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
    });
    await sameAsJournal(p);
  });

  test("schedule.time.04: a time given to an all-day plan, and taken off again, leaves none on it", async () => {
    const p = await person(api, boss, "time04");
    const id: string = (await make(p, { title: "병원", placement: on("2026-11-26") })).body.data.id;
    const timed = await change(p, id, { when: { kind: "timed", start: "09:00" } });
    expect(timed.body.data.when).toEqual({ kind: "timed", start: "09:00" });
    expect((await listed(p))[0]?.when).toEqual({ kind: "timed", start: "09:00" });
    const back = await change(p, id, { when: { kind: "allDay" } });
    expect(back.status).toBe(200);
    expect(back.body.data).not.toHaveProperty("when");
    expect((await listed(p))[0]).not.toHaveProperty("when");
    await sameAsJournal(p);
  });

  test("schedule.time.05: a plan that is not there is 404, and the someday list takes no time or day", async () => {
    const p = await person(api, boss, "time05");
    const missing = await change(p, itemId(), { when: { kind: "timed", start: "09:00" } });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
    const refused = await make(p, {
      title: "언젠가",
      placement: { kind: "someday" },
      when: { kind: "timed", start: "09:00" },
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/when" });
    const someday = await make(p, { title: "언젠가", placement: { kind: "someday" }, memo: "책" });
    expect(someday.status).toBe(200);
    const id: string = someday.body.data.id;
    for (const body of [
      { placement: on("2026-11-27"), today: TODAY },
      { when: { kind: "timed", start: "09:00" } },
    ]) {
      const asked = await change(p, id, body);
      expect(asked.status).toBe(400);
      expect(asked.body.error.code).toBe("INPUT_INVALID");
    }
    expect((await change(p, id, { memo: "책 두 권" })).body.data.memo).toBe("책 두 권");
  });

  test("schedule.time.06: 19:30 to 21:30 is read back as it was written, and the end may be left out", async () => {
    const p = await person(api, boss, "time06");
    const made = await make(p, {
      title: "독서 모임",
      placement: on("2026-11-26"),
      when: { kind: "timed", start: "19:30", end: "21:30" },
    });
    expect(made.body.data.when).toEqual({ kind: "timed", start: "19:30", end: "21:30" });
    const open = await make(p, {
      title: "전화",
      placement: on("2026-11-26"),
      when: { kind: "timed", start: "08:05" },
    });
    expect(open.body.data.when).toEqual({ kind: "timed", start: "08:05" });
    expect((await listed(p)).map((row) => row.when)).toEqual(
      expect.arrayContaining([
        { kind: "timed", start: "19:30", end: "21:30" },
        { kind: "timed", start: "08:05" },
      ]),
    );
    await sameAsJournal(p);
  });

  test("schedule.time.07: an end that is not after the start, or a time that is not a time, is refused", async () => {
    const p = await person(api, boss, "time07");
    for (const when of [
      { kind: "timed", start: "19:30", end: "09:30" },
      { kind: "timed", start: "19:30", end: "19:30" },
    ]) {
      const refused = await make(p, { title: "거꾸로", placement: on("2026-11-26"), when });
      expect(refused.status).toBe(400);
      expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/when/end" });
    }
    for (const start of ["7:30pm", "24:00", "19:60", "1930"]) {
      const refused = await make(p, {
        title: "형식",
        placement: on("2026-11-26"),
        when: { kind: "timed", start },
      });
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
    }
    const id: string = (await make(p, { title: "하나", placement: on("2026-11-26") })).body.data.id;
    const edited = await change(p, id, { when: { kind: "timed", start: "10:00", end: "09:00" } });
    expect(edited.status).toBe(400);
    expect(await noPlans(p)).toBe(1);
    expect((await listed(p))[0]).not.toHaveProperty("when");
  });
});

describe("a plan over several days", () => {
  const MONTH_OF = (month: string, to: string) => ({
    on: { $lte: to },
    endOn: { $gte: `${month}-01` },
  });

  test("schedule.time.08: a plan with an end day is one plan, found from any month it spans, checked once", async () => {
    const p = await person(api, boss, "time08");
    const made = await make(p, {
      title: "여행",
      placement: on("2026-11-28"),
      when: { kind: "span", to: "2026-11-30" },
    });
    expect(made.status).toBe(200);
    expect(made.body.data.when).toEqual({ kind: "span", to: "2026-11-30" });
    const id: string = made.body.data.id;
    const across = await make(p, {
      title: "이사",
      placement: on("2026-11-30"),
      when: { kind: "span", to: "2026-12-02" },
    });
    expect(across.body.meta.scopes).toEqual(["schedule:month:2026-11", "schedule:month:2026-12"]);
    const inNovember = await listed(p, MONTH_OF("2026-11", "2026-11-30"));
    expect(inNovember.map((row) => row.title).toSorted()).toEqual(["여행", "이사"]);
    const inDecember = await listed(p, MONTH_OF("2026-12", "2026-12-31"));
    expect(inDecember.map((row) => row.title)).toEqual(["이사"]);
    const done = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, {
      today: TODAY,
    });
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ outcome: "done", doneOn: TODAY, early: true });
    expect((await listed(p)).filter((row) => row.outcome === "done")).toHaveLength(1);
    await sameAsJournal(p);
  });

  test("schedule.time.09: the month counts a plan over several days once, on its last day, and done before it is a bonus", async () => {
    const p = await person(api, boss, "time09");
    await make(p, {
      title: "짧은 여행",
      placement: on("2026-11-26"),
      when: { kind: "span", to: "2026-11-27" },
    });
    await make(p, {
      title: "월 넘기는 일",
      placement: on("2026-10-30"),
      when: { kind: "span", to: "2026-11-02" },
    });
    const early: string = (
      await make(p, {
        title: "일찍 해낼 여행",
        placement: on("2026-11-28"),
        when: { kind: "span", to: "2026-11-30" },
      })
    ).body.data.id;
    await atDay("2026-11-26", () =>
      as(api, p.cookie).write("POST", `/v1/plan-items/${early}/complete`, { today: "2026-11-26" }),
    );
    const numbers = (month: string) =>
      atDay(
        "2026-11-30",
        async () =>
          (await insights(api, p, { month: { $eq: month }, asOf: { $eq: "2026-11-30" } })).body.data
            .items[0],
      );
    expect(await numbers("2026-11")).toMatchObject({ planned: 2, done: 0, open: 2, bonus: 1 });
    expect(await numbers("2026-10")).toMatchObject({ planned: 0, open: 0, done: 0 });
  });

  test("schedule.time.10: an end day that is not after the first day is refused and nothing is written", async () => {
    const p = await person(api, boss, "time10");
    for (const to of ["2026-11-28", "2026-11-27"]) {
      const refused = await make(p, {
        title: "거꾸로",
        placement: on("2026-11-28"),
        when: { kind: "span", to },
      });
      expect(refused.status).toBe(400);
      expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/when/to" });
    }
    const id: string = (await make(p, { title: "하나", placement: on("2026-11-28") })).body.data.id;
    const edited = await change(p, id, { when: { kind: "span", to: "2026-11-28" } });
    expect(edited.status).toBe(400);
    expect(await noPlans(p)).toBe(1);
  });
});

describe("the memo of a plan", () => {
  test("schedule.time.11: a memo of several lines is kept, changed and taken off, and an address stays text", async () => {
    const p = await person(api, boss, "time11");
    const memo = "합정 책방\nhttps://example.com/book?id=1\n시집 두 권 챙기기";
    const made = await make(p, { title: "독서 모임", placement: on("2026-11-26"), memo });
    expect(made.body.data.memo).toBe(memo);
    const id: string = made.body.data.id;
    expect((await change(p, id, { memo: "장소 바뀜" })).body.data.memo).toBe("장소 바뀜");
    expect((await listed(p))[0]?.memo).toBe("장소 바뀜");
    const off = await change(p, id, { memo: "" });
    expect(off.status).toBe(200);
    expect(off.body.data).not.toHaveProperty("memo");
    await sameAsJournal(p);
  });

  test("schedule.time.12: a memo over 2,000 characters is refused and the plan stays as it was; 2,000 is taken", async () => {
    const p = await person(api, boss, "time12");
    const id: string = (await make(p, { title: "하나", placement: on("2026-11-26"), memo: "처음" }))
      .body.data.id;
    const long = "가".repeat(2001);
    const refused = await change(p, id, { memo: long });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("INPUT_INVALID");
    expect((await make(p, { title: "둘", placement: on("2026-11-26"), memo: long })).status).toBe(
      400,
    );
    expect((await listed(p)).map((row) => row.memo)).toEqual(["처음"]);
    const exact = await change(p, id, { memo: "가".repeat(2000) });
    expect(exact.status).toBe(200);
    expect(exact.body.data.memo).toHaveLength(2000);
  });
});

describe("the day of a plan", () => {
  test("schedule.time.13: changing the day moves the plan with no trace and no new plan, and both months are told", async () => {
    const p = await person(api, boss, "time13");
    const id: string = (await make(p, { title: "하나", placement: on("2026-11-27") })).body.data.id;
    const moved = await change(p, id, { placement: on("2026-11-29"), today: TODAY });
    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({ placement: on("2026-11-29") });
    expect(moved.body.data).not.toHaveProperty("movedTo");
    expect(moved.body.meta.scopes).toEqual(["schedule:month:2026-11"]);
    const trip: string = (
      await make(p, {
        title: "여행",
        placement: on("2026-11-28"),
        when: { kind: "span", to: "2026-11-30" },
      })
    ).body.data.id;
    const shifted = await change(p, trip, { placement: on("2026-11-30"), today: TODAY });
    expect(shifted.body.data).toMatchObject({
      placement: on("2026-11-30"),
      when: { kind: "span", to: "2026-12-02" },
    });
    expect(shifted.body.meta.scopes).toEqual(["schedule:month:2026-11", "schedule:month:2026-12"]);
    const rows = await listed(p);
    expect(rows).toHaveLength(2);
    expect(rows.some((row) => row.movedTo !== undefined || row.movedFrom !== undefined)).toBe(
      false,
    );
    const types = (await journalOf(api, p.id)).map((fact) => fact.type);
    expect(types).not.toContain("schedule/ItemMoved");
    expect(types.filter((type) => type === "schedule/ItemRevised")).toHaveLength(2);
    await sameAsJournal(p);
  });

  test("schedule.time.14: a plan not done whose day is past, or a plan done, keeps its day; a change of day with no today is refused", async () => {
    const p = await person(api, boss, "time14");
    const past: string = (await make(p, { title: "지난 일", placement: on("2026-11-20") })).body
      .data.id;
    const locked = await change(p, past, { placement: on("2026-11-27"), today: TODAY });
    expect(locked.status).toBe(409);
    expect(locked.body.error).toMatchObject({
      code: "PLAN_ITEM_CONFLICT",
      details: { reason: "date-locked" },
    });
    // its other parts can still be changed, and it can still be postponed
    expect((await change(p, past, { title: "지난 일 (메모)", memo: "미루자" })).status).toBe(200);
    const doneId: string = (await make(p, { title: "한 일", placement: on("2026-11-22") })).body
      .data.id;
    await as(api, p.cookie).write("POST", `/v1/plan-items/${doneId}/complete`, { today: TODAY });
    const done = await change(p, doneId, { placement: on("2026-11-27"), today: TODAY });
    expect(done.status).toBe(409);
    expect(done.body.error).toMatchObject({
      code: "PLAN_ITEM_CONFLICT",
      details: { reason: "done" },
    });
    const future: string = (await make(p, { title: "앞날", placement: on("2026-11-27") })).body.data
      .id;
    const noToday = await change(p, future, { placement: on("2026-11-28") });
    expect(noToday.status).toBe(400);
    expect(noToday.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/today" });
    const rows = await listed(p);
    expect(rows.find((row) => row.id === past)?.placement).toEqual(on("2026-11-20"));
    expect(rows.find((row) => row.id === future)?.placement).toEqual(on("2026-11-27"));
  });

  test("schedule.time.15: a postponement carries the time and the memo, and the length of the days, to the new plan", async () => {
    const p = await person(api, boss, "time15");
    const timed: string = (
      await make(p, {
        title: "독서 모임",
        placement: on("2026-11-26"),
        when: { kind: "timed", start: "19:30", end: "21:30" },
        memo: "합정 책방",
      })
    ).body.data.id;
    const trip: string = (
      await make(p, {
        title: "여행",
        placement: on("2026-11-26"),
        when: { kind: "span", to: "2026-11-28" },
      })
    ).body.data.id;
    const postpone = (id: string, to: string) =>
      as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
        newId: itemId(),
        to: on(to),
        today: TODAY,
      });
    const second = await postpone(timed, "2026-11-29");
    expect(second.body.data).toMatchObject({
      placement: on("2026-11-29"),
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
      movedFrom: { id: timed },
    });
    const away = await postpone(trip, "2026-11-29");
    expect(away.body.data.when).toEqual({ kind: "span", to: "2026-12-01" });
    expect(away.body.meta.scopes).toEqual(["schedule:month:2026-11", "schedule:month:2026-12"]);
    const rows = await listed(p);
    expect(rows.find((row) => row.id === timed)?.movedTo).toEqual(on("2026-11-29"));
    // given back whole, the first is open where it was with its time
    const back = await as(api, p.cookie).write("POST", `/v1/plan-items/${timed}/revert-move`, {});
    expect(back.status).toBe(200);
    expect((await listed(p)).find((row) => row.id === timed)?.when).toEqual({
      kind: "timed",
      start: "19:30",
      end: "21:30",
    });
    await sameAsJournal(p);
  });
});

describe("old apps", () => {
  test("schedule.time.16: an app of the contract before the time and the days is asked to open again; the new one and a script are read", async () => {
    const p = await person(api, boss, "time16");
    const old = as(api, p.cookie, { "nabom-contract": String(MIN_CLIENT_CONTRACT - 1) });
    const refused = await old.write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "옛 앱",
      placement: on("2026-11-26"),
    });
    expect(refused.status).toBe(422);
    expect(refused.body.error).toMatchObject({ code: "CLIENT_UNSUPPORTED", retryable: false });
    const reads = await old.get("/v1/whoami");
    expect(reads.status).toBe(422);
    expect(await noPlans(p)).toBe(0);
    const current = as(api, p.cookie, { "nabom-contract": String(CONTRACT_VERSION) });
    expect(
      (
        await current.write("POST", "/v1/plan-items", {
          id: `itm_${uuid7()}`,
          title: "새 앱",
          placement: on("2026-11-26"),
          when: { kind: "timed", start: "09:00" },
        })
      ).status,
    ).toBe(200);
    expect((await as(api, p.cookie).get("/v1/whoami")).status).toBe(200);
  });
});
