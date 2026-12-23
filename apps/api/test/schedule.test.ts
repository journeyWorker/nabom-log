import { CONTRACT_VERSION, MIN_CLIENT_CONTRACT } from "@nabom/contract";
import { type JournalFact, replay } from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, inviteId, itemId, MONTH, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;
let member: string;
let another: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
  for (const email of ["member@example.com", "other@example.com"])
    await as(api, boss).write("POST", "/v1/invites", { id: inviteId(), email });
  member = await signInAs(api.db, { id: "usr_member", email: "member@example.com" });
  another = await signInAs(api.db, { id: "usr_other", email: "another@example.com" });
});
afterAll(async () => {
  await api.close();
});

const add = (cookie: string, on: string, title = "산책", category?: string, id = itemId()) =>
  as(api, cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    ...(category === undefined ? {} : { category }),
    placement: { kind: "date", on },
  });

const month = async (cookie: string) =>
  (await as(api, cookie).query("/v1/plan-items", MONTH)).body.data.items as Array<{
    id: string;
    title: string;
    category: string;
    outcome: string;
    doneOn?: string;
    early?: boolean;
  }>;

const TODAY = "2026-11-25";

describe("a plan item", () => {
  test("schedule.item.01: a title and a category write an open plan item on its day", async () => {
    const made = await add(member, "2026-11-26", "병원 가기", "appointment");
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({
      title: "병원 가기",
      category: "appointment",
      placement: { kind: "date", on: "2026-11-26" },
      outcome: "open",
    });
    expect(made.body.meta.scopes).toEqual(["schedule:month:2026-11"]);
    const without = await add(member, "2026-11-26", "기본 카테고리");
    expect(without.body.data.category).toBe("todo");
    expect((await month(member)).map((item) => item.id)).toContain(made.body.data.id);
  });

  test("schedule.item.02, schedule.time.02, schedule.someday.02: a blank title is 400 and nothing is written, on a day or on the someday list", async () => {
    const someday = async () =>
      (
        await as(api, member).query("/v1/plan-items", {
          where: { placement: "someday", moved: false },
        })
      ).body.data.items;
    const before = [(await month(member)).length, await someday()];
    for (const title of ["", "   "]) {
      const refused = await add(member, "2026-11-27", title);
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
    }
    const long = await add(member, "2026-11-27", "가".repeat(101));
    expect(long.status).toBe(400);
    const unplaced = await as(api, member).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "   ",
      placement: { kind: "someday" },
    });
    expect(unplaced.status).toBe(400);
    expect(unplaced.body.error.code).toBe("INPUT_INVALID");
    expect([(await month(member)).length, await someday()]).toEqual(before);
  });

  test("schedule.item.03: done before its day is dated today and early; pressing again opens it", async () => {
    const made = await add(member, "2026-11-28", "앞날");
    const id: string = made.body.data.id;
    const done = await as(api, member).write("POST", `/v1/plan-items/${id}/complete`, {
      today: TODAY,
    });
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({
      outcome: "done",
      doneOn: TODAY,
      early: true,
      title: "앞날",
    });
    const reopened = await as(api, member).write("POST", `/v1/plan-items/${id}/reopen`);
    expect(reopened.body.data.outcome).toBe("open");
    expect(reopened.body.data.doneOn).toBeUndefined();
    expect(reopened.body.data.early).toBeUndefined();
  });

  test("schedule.item.04: a plan for today or a past day is done on its own day", async () => {
    const past = (await add(member, "2026-11-10", "지난날")).body.data.id;
    const today = (await add(member, TODAY, "오늘")).body.data.id;
    const a = await as(api, member).write("POST", `/v1/plan-items/${past}/complete`, {
      today: TODAY,
    });
    const b = await as(api, member).write("POST", `/v1/plan-items/${today}/complete`, {
      today: TODAY,
    });
    expect(a.body.data).toMatchObject({ doneOn: "2026-11-10" });
    expect(a.body.data.early).toBeUndefined();
    expect(b.body.data).toMatchObject({ doneOn: TODAY });
    const again = await as(api, member).write("POST", `/v1/plan-items/${past}/complete`, {
      today: TODAY,
    });
    expect(again.status).toBe(200);
    expect(again.body.data.doneOn).toBe("2026-11-10");
  });

  test("schedule.item.05: the title and the category change, a blank title is refused, the day does not", async () => {
    const id: string = (await add(member, "2026-11-12", "고칠 것")).body.data.id;
    const changed = await as(api, member).write("PATCH", `/v1/plan-items/${id}`, {
      title: "고친 것",
      category: "important",
    });
    expect(changed.body.data).toMatchObject({
      title: "고친 것",
      category: "important",
      placement: { on: "2026-11-12" },
      outcome: "open",
    });
    const blank = await as(api, member).write("PATCH", `/v1/plan-items/${id}`, { title: " " });
    expect(blank.status).toBe(400);
    const empty = await as(api, member).write("PATCH", `/v1/plan-items/${id}`, {});
    expect(empty.status).toBe(400);
    const moved = await as(api, member).write("PATCH", `/v1/plan-items/${id}`, {
      on: "2026-11-30",
    });
    expect(moved.status).toBe(400);
    expect((await month(member)).find((item) => item.id === id)?.title).toBe("고친 것");
  });

  test("schedule.item.06: a discarded plan item leaves the month; a second discard and a done are 404", async () => {
    const id: string = (await add(member, "2026-11-14", "지울 것")).body.data.id;
    expect((await as(api, member).write("DELETE", `/v1/plan-items/${id}`)).body.data).toEqual({
      id,
    });
    expect((await month(member)).map((item) => item.id)).not.toContain(id);
    const again = await as(api, member).write("DELETE", `/v1/plan-items/${id}`);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
    const done = await as(api, member).write("POST", `/v1/plan-items/${id}/complete`, {
      today: TODAY,
    });
    expect(done.status).toBe(404);
  });

  test("schedule.item.07: add, done, revise and discard leave four events in order, and folding them again gives the same rows", async () => {
    const id: string = (await add(another, "2026-12-02", "네 줄")).body.data.id;
    await as(api, another).write("POST", `/v1/plan-items/${id}/complete`, { today: TODAY });
    await as(api, another).write("PATCH", `/v1/plan-items/${id}`, { title: "네 줄 고침" });
    const events = async () =>
      (
        await api.db
          .prepare("SELECT type FROM journal WHERE owner = ? AND subject_id = ? ORDER BY seq")
          .bind("usr_other", id)
          .all<{ type: string }>()
      ).results.map((row) => row.type);
    const folded = async () => {
      const rows = (
        await api.db
          .prepare(
            "SELECT type, subject_kind AS subjectKind, subject_id AS subjectId, occurred_at AS occurredAt, cause, payload FROM journal WHERE owner = ? ORDER BY seq",
          )
          .bind("usr_other")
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
      const world = replay(rows);
      if (Result.isFailure(world)) throw new Error(world.failure);
      return world.success;
    };
    const projected = async () =>
      (
        await api.db
          .prepare(
            'SELECT id, title, category, "on", outcome, done_on FROM plan_items WHERE owner = ? ORDER BY id',
          )
          .bind("usr_other")
          .all<{
            id: string;
            title: string;
            category: string;
            on: string | null;
            outcome: string;
            done_on: string | null;
          }>()
      ).results;
    const sameRows = async () => {
      const world = await folded();
      expect(
        [...world.items.values()]
          .map((item) => ({
            id: item.id,
            title: item.title,
            category: item.category,
            on: item.placement.kind === "date" ? item.placement.on : null,
            outcome: item.outcome,
            done_on: item.doneOn ?? null,
          }))
          .sort((a, b) => (a.id < b.id ? -1 : 1)),
      ).toEqual(await projected());
    };
    await sameRows();
    await as(api, another).write("DELETE", `/v1/plan-items/${id}`);
    expect(await events()).toEqual([
      "schedule/ItemAdded",
      "schedule/ItemDone",
      "schedule/ItemRevised",
      "schedule/ItemDiscarded",
    ]);
    await sameRows();
    expect((await folded()).items.has(id)).toBe(false);
  });
});

describe("the device's clock", () => {
  test("schedule.item.08: a today more than a day ahead of the server's is refused on every write that reads it", async () => {
    const id: string = (await add(member, "2026-11-25", "시계")).body.data.id;
    const wrong = { today: "2026-11-28" };
    const attempts = [
      as(api, member).write("POST", `/v1/plan-items/${id}/complete`, wrong),
      as(api, member).write("POST", `/v1/plan-items/${id}/move`, {
        ...wrong,
        newId: itemId(),
        to: { kind: "date", on: "2026-11-30" },
      }),
      as(api, member).write("DELETE", `/v1/plan-series/ser_${uuid7()}`, wrong),
      as(api, member).write(
        "POST",
        `/v1/plan-series/ser_${uuid7()}/occurrences/2026-11-25/complete`,
        wrong,
      ),
    ];
    for (const refused of await Promise.all(attempts)) {
      expect(refused.status).toBe(400);
      expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/today" });
    }
    const near = await as(api, member).write("POST", `/v1/plan-items/${id}/complete`, {
      today: "2026-11-26",
    });
    expect(near.status).toBe(200);
  });
});

describe("the month", () => {
  test("schedule.month.01: a month gives only its plan items in the order they were written", async () => {
    const who = await signInAs(api.db, { id: "usr_other", email: "other@example.com" });
    const first = (await add(who, "2026-10-31", "10월 말")).body.data.id;
    const second = (await add(who, "2026-11-03", "둘째 날 먼저")).body.data.id;
    const third = (await add(who, "2026-11-03", "둘째 날 나중")).body.data.id;
    const next = (await add(who, "2026-12-01", "12월")).body.data.id;
    const ids = (await month(who)).map((item) => item.id);
    expect(ids).not.toContain(first);
    expect(ids).not.toContain(next);
    expect(ids.indexOf(second)).toBeLessThan(ids.indexOf(third));
    const paged = await as(api, who).query("/v1/plan-items", MONTH, "?limit=1");
    expect(paged.body.data.items).toHaveLength(1);
    expect(paged.body.data.nextCursor).toBeDefined();
  });

  test("schedule.month.02: a field the registry lacks is refused as QUERY_INVALID at its pointer", async () => {
    const unknown = await as(api, member).query("/v1/plan-items", { where: { title: "x" } });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/title" });
  });
});

describe("sync", () => {
  test("account.sync.01: the same write sent again leaves one plan item and the same answer", async () => {
    const id = itemId();
    const key = uuid7();
    const body = { id, title: "한 번만", placement: { kind: "date", on: "2026-11-05" } };
    const one = await as(api, member).write("POST", "/v1/plan-items", body, key);
    const two = await as(api, member).write("POST", "/v1/plan-items", body, key);
    expect(two.status).toBe(200);
    expect(two.body.data).toEqual(one.body.data);
    expect((await month(member)).filter((item) => item.id === id)).toHaveLength(1);
    const other = await as(api, member).write(
      "POST",
      "/v1/plan-items",
      { ...body, title: "다른 것" },
      key,
    );
    expect(other.status).toBe(409);
    expect(other.body.error.code).toBe("OPERATION_REUSED");
    const reused = await add(member, "2026-11-05", "같은 id", undefined, id);
    expect(reused.status).toBe(409);
    expect(reused.body.error.code).toBe("PLAN_ITEM_CONFLICT");
    const noKey = await fetch(`${api.url}/v1/plan-items`, {
      method: "POST",
      headers: { cookie: member, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(noKey.status).toBe(400);
  });

  test("account.sync.02: summarize gives the months that changed after a position and the end of the journal", async () => {
    const person = await signInAs(api.db, { id: "usr_other", email: "other@example.com" });
    const empty = await as(api, person).query("/v1/events/summarize", {
      where: { seq: { $gt: 0 } },
      groupBy: ["scope"],
    });
    const head: number = empty.body.meta.head ?? 0;
    expect(head).toBeGreaterThan(0);
    const w = await add(person, "2027-01-15", "내년");
    expect(w.body.meta.head).toBe(head + 1);
    const after = await as(api, person).query("/v1/events/summarize", {
      where: { seq: { $gt: head } },
      groupBy: ["scope"],
    });
    expect(after.body.data.items).toEqual([{ scope: "schedule:month:2027-01", count: 1 }]);
    expect(after.body.meta.head).toBe(head + 1);
    const none = await as(api, person).query("/v1/events/summarize", {
      where: { seq: { $gt: head + 1 } },
      groupBy: ["scope"],
    });
    expect(none.body.data.items).toEqual([]);
    const early = await add(person, "2027-02-01", "앞날 함");
    await as(api, person).write("POST", `/v1/plan-items/${early.body.data.id}/complete`, {
      today: TODAY,
    });
    const both = await as(api, person).query("/v1/events/summarize", {
      where: { seq: { $gt: head + 1 } },
      groupBy: ["scope"],
    });
    expect(both.body.data.items.map((i: { scope: string }) => i.scope)).toEqual([
      "schedule:month:2026-11",
      "schedule:month:2027-02",
    ]);
    const wrong = await as(api, person).query("/v1/events/summarize", { where: { title: "x" } });
    expect(wrong.status).toBe(400);
  });

  test("account.sync.03: a person reads and writes only their own plan items", async () => {
    const mine = await add(another, "2026-11-20", "다른 사람의 일정");
    const id: string = mine.body.data.id;
    expect((await month(member)).map((item) => item.id)).not.toContain(id);
    const touch = await as(api, member).write("POST", `/v1/plan-items/${id}/complete`, {
      today: TODAY,
    });
    expect(touch.status).toBe(404);
    expect((await as(api, member).write("DELETE", `/v1/plan-items/${id}`)).status).toBe(404);
    expect((await month(another)).find((item) => item.id === id)?.outcome).toBe("open");
    const claim = await add(member, "2026-11-20", "id 가로채기", undefined, id);
    expect(claim.status).toBe(200);
    expect((await month(another)).find((item) => item.id === id)?.title).toBe("다른 사람의 일정");
  });

  test("account.sync.04: writes from two devices of one person at once are all applied and seq has no gap", async () => {
    const sends = Array.from({ length: 8 }, (_, n) => ({
      key: uuid7(),
      body: { id: itemId(), title: `동시 ${n}`, placement: { kind: "date", on: "2026-11-18" } },
    }));
    const send = ({ key, body }: (typeof sends)[number]) =>
      as(api, member).write("POST", "/v1/plan-items", body, key);
    const first = await Promise.all(sends.map(send));
    for (const status of first.map((reply) => reply.status))
      expect(status === 200 || status === 503).toBe(true);
    // a busy journal is retried one at a time with the same key: applied once, never twice
    for (const [n, reply] of first.entries()) {
      const item = sends[n];
      if (reply.status === 200 || item === undefined) continue;
      expect((await send(item)).status).toBe(200);
    }
    const stored = await api.db
      .prepare("SELECT COUNT(*) AS n FROM plan_items WHERE owner = ? AND title LIKE '동시 %'")
      .bind("usr_member")
      .first<{ n: number }>();
    expect(stored?.n).toBe(8);
    const seqs = (
      await api.db
        .prepare("SELECT seq FROM journal WHERE owner = ? ORDER BY seq")
        .bind("usr_member")
        .all<{ seq: number }>()
    ).results.map((row) => row.seq);
    expect(seqs).toEqual(seqs.map((_, index) => index + 1));
  });

  test("account.sync.05: changing a plan item that is not there is 404 PLAN_ITEM_NOT_FOUND", async () => {
    const missing = await as(api, member).write("PATCH", `/v1/plan-items/${itemId()}`, {
      title: "없는 것",
    });
    expect(missing.status).toBe(404);
    expect(missing.body.error).toMatchObject({ code: "PLAN_ITEM_NOT_FOUND", retryable: false });
    const done = await as(api, member).write("POST", `/v1/plan-items/${itemId()}/complete`, {
      today: TODAY,
    });
    expect(done.status).toBe(404);
  });
});

describe("old apps", () => {
  test("app.client.01: a write from a contract the server no longer reads is 422 CLIENT_UNSUPPORTED", async () => {
    for (const version of ["0", String(MIN_CLIENT_CONTRACT - 1)]) {
      const old = as(api, member, { "nabom-contract": version });
      const refused = await old.write("POST", "/v1/plan-items", {
        id: itemId(),
        title: "옛 앱",
        placement: { kind: "date", on: "2026-11-05" },
      });
      expect(refused.status).toBe(422);
      expect(refused.body.error).toMatchObject({ code: "CLIENT_UNSUPPORTED", retryable: false });
    }
    const current = as(api, member, { "nabom-contract": String(CONTRACT_VERSION) });
    expect((await current.get("/v1/whoami")).status).toBe(200);
  });
});
