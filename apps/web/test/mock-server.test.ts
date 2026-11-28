import { monthlyRrule } from "@nabom/domain";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { handlers } from "../mocks/handlers.ts";
import { resetState } from "../mocks/store.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/** The mock server answers as the contract says; each test is something a person would notice. */
const server = setupServer(...handlers);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});

const today = todayOf();
const tomorrow = addDays(today, 1);
const date = (on: string) => ({ kind: "date", on });
const SOMEDAY = { kind: "someday" };
const base = "http://localhost";

interface Answer {
  readonly status: number;
  readonly body: {
    readonly ok: boolean;
    readonly data: Record<string, unknown> & {
      readonly items: ReadonlyArray<Record<string, unknown>>;
    };
    readonly error: {
      readonly code: string;
      readonly field?: string;
      readonly details?: { readonly reason: string };
    };
    readonly meta: { readonly scopes?: ReadonlyArray<string> };
  };
}

const send = async (
  method: string,
  path: string,
  body?: object,
  key: string | null = uuidv7(),
): Promise<Answer> => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(key === null || method === "GET" || method === "QUERY" ? {} : { "Idempotency-Key": key }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

const create = (placement: object, title = "a") => {
  const id = newId("itm");
  return send("POST", "/v1/plan-items", { id, title, category: "todo", placement }).then((r) => ({
    id,
    ...r,
  }));
};
const list = (where: object, paging = "") => send("QUERY", `/v1/plan-items${paging}`, { where });
const ids = (answer: Answer): ReadonlyArray<unknown> => answer.body.data.items.map((i) => i["id"]);

beforeEach(() => {
  resetState(today, true);
});

describe("writes", () => {
  test("a write sent twice with the same key makes one plan", async () => {
    const key = uuidv7();
    const id = newId("itm");
    const plan = { id, title: "a", category: "todo", placement: date(today) };
    expect((await send("POST", "/v1/plan-items", plan, key)).status).toBe(200);
    expect((await send("POST", "/v1/plan-items", plan, key)).status).toBe(200);
    expect(ids(await list({ on: today }))).toEqual([id]);
  });

  test("the same key for another command is refused", async () => {
    const key = uuidv7();
    await create(date(today));
    await send(
      "POST",
      "/v1/plan-items",
      { id: newId("itm"), title: "a", category: "todo", placement: date(today) },
      key,
    );
    const other = await send(
      "POST",
      "/v1/plan-items",
      { id: newId("itm"), title: "b", category: "todo", placement: date(today) },
      key,
    );
    expect(other.status).toBe(409);
    expect(other.body.error.code).toBe("OPERATION_REUSED");
  });

  test("a write without a key is refused with the field named", async () => {
    const answer = await send(
      "POST",
      "/v1/plan-items",
      { id: newId("itm"), title: "a", category: "todo", placement: SOMEDAY },
      null,
    );
    expect(answer.status).toBe(400);
    expect(answer.body.error).toMatchObject({ code: "INPUT_INVALID", field: "Idempotency-Key" });
  });

  test("a blank title is refused", async () => {
    expect((await create(SOMEDAY, "  ")).status).toBe(400);
  });

  test("a body the contract does not know is refused: an old `doneOn` is not read as `today`", async () => {
    const series = newId("ser");
    await send("POST", "/v1/plan-series", {
      id: series,
      title: "월세",
      category: "fixed",
      rrule: monthlyRrule(Number(today.slice(8))),
      start: today,
    });
    const refused = await send("POST", `/v1/plan-series/${series}/occurrences/${today}/complete`, {
      doneOn: today,
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("INPUT_INVALID");
  });

  test("a write answers with the ranges of the calendar it touched", async () => {
    const made = await create(date(today));
    expect(made.body.meta.scopes).toEqual([`schedule:month:${today.slice(0, 7)}`]);
    const someday = await create(SOMEDAY);
    expect(someday.body.meta.scopes).toEqual(["schedule:someday"]);
  });
});

describe("reading", () => {
  test("the plans of a stretch and the plans waiting in 언젠가 are apart", async () => {
    const day = await create(date(tomorrow));
    const waiting = await create(SOMEDAY);
    expect(ids(await list({ placement: "someday" }))).toEqual([waiting.id]);
    expect(ids(await list({ on: { $gte: tomorrow, $lte: tomorrow } }))).toEqual([day.id]);
  });

  test("the waiting list is the oldest first, a page at a time, and not what was moved on", async () => {
    const first = await create(SOMEDAY, "one");
    const second = await create(SOMEDAY, "two");
    const third = await create(SOMEDAY, "three");
    await send("POST", `/v1/plan-items/${second.id}/move`, {
      newId: newId("itm"),
      to: date(tomorrow),
      today,
    });
    const where = { placement: "someday", moved: false };
    const page = await list(where, "?limit=1");
    expect(ids(page)).toEqual([first.id]);
    const cursor = String(page.body.data["nextCursor"]);
    const next = await list(where, `?limit=1&cursor=${cursor}`);
    expect(ids(next)).toEqual([third.id]);
    expect(next.body.data["nextCursor"]).toBeUndefined();
  });

  test("a page larger than the collection gives is refused", async () => {
    const answer = await list({}, "?limit=500");
    expect(answer.status).toBe(422);
    expect(answer.body.error.code).toBe("QUERY_INVALID");
  });

  test("expanding more than 400 days is refused", async () => {
    const answer = await send("QUERY", "/v1/plan-series/expand", {
      from: today,
      to: addDays(today, 401),
    });
    expect(answer.status).toBe(400);
  });
});

describe("postponing", () => {
  test("it makes a new plan and leaves a trace; the answer is the new plan", async () => {
    const origin = await create(date(today));
    const newItem = newId("itm");
    const moved = await send("POST", `/v1/plan-items/${origin.id}/move`, {
      newId: newItem,
      to: date(tomorrow),
      today,
    });
    expect(moved.body.data).toMatchObject({
      id: newItem,
      placement: date(tomorrow),
      outcome: "open",
    });
    expect(moved.body.data["movedFrom"]).toEqual({ id: origin.id, on: today });
    const trace = (await list({ on: today })).body.data.items[0];
    expect(trace?.["movedTo"]).toEqual(date(tomorrow));
  });

  test("the move needs `today`, and a past day, the same day and someday again are refused", async () => {
    const origin = await create(date(today));
    const move = (body: object) =>
      send("POST", `/v1/plan-items/${origin.id}/move`, { newId: newId("itm"), ...body });
    expect((await move({ to: date(tomorrow) })).status).toBe(400);
    for (const to of [date(addDays(today, -1)), date(today)])
      expect((await move({ to, today })).body.error).toMatchObject({
        code: "INPUT_INVALID",
        field: "/to",
      });
    const waiting = await create(SOMEDAY);
    const again = await send("POST", `/v1/plan-items/${waiting.id}/move`, {
      newId: newId("itm"),
      to: SOMEDAY,
      today,
    });
    expect(again.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/to" });
  });

  test("a plan in 언젠가 is raised to a day, and the list no longer has it", async () => {
    const waiting = await create(SOMEDAY);
    const raised = await send("POST", `/v1/plan-items/${waiting.id}/move`, {
      newId: newId("itm"),
      to: date(tomorrow),
      today,
    });
    expect(raised.status).toBe(200);
    expect(raised.body.meta.scopes).toEqual(expect.arrayContaining(["schedule:someday"]));
    expect(ids(await list({ placement: "someday", moved: false }))).toEqual([]);
  });

  test("the whole chain is given back, and the answer is the id; `correction` is read", async () => {
    const origin = await create(date(today));
    const middle = newId("itm");
    await send("POST", `/v1/plan-items/${origin.id}/move`, {
      newId: middle,
      to: date(tomorrow),
      today,
    });
    await send("POST", `/v1/plan-items/${middle}/move`, {
      newId: newId("itm"),
      to: date(addDays(today, 2)),
      today,
    });
    const back = await send("POST", `/v1/plan-items/${middle}/revert-move`, { correction: true });
    expect(back.body.data).toEqual({ id: middle });
    expect(ids(await list({}))).toEqual([origin.id]);
    expect((await list({})).body.data.items[0]?.["movedTo"]).toBeUndefined();
  });

  test("it cannot be given back once its end is done", async () => {
    const origin = await create(date(today));
    const end = newId("itm");
    await send("POST", `/v1/plan-items/${origin.id}/move`, {
      newId: end,
      to: date(tomorrow),
      today,
    });
    await send("POST", `/v1/plan-items/${end}/complete`, { today });
    const refused = await send("POST", `/v1/plan-items/${origin.id}/revert-move`, {});
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("PLAN_ITEM_CONFLICT");
    expect(refused.body.error.details).toEqual({ reason: "chain-done" });
  });

  test("a plan that is not there is 404", async () => {
    const gone = await send("POST", `/v1/plan-items/${newId("itm")}/complete`, { today });
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
  });
});

describe("repeats", () => {
  const start = async () => {
    const series = newId("ser");
    await send("POST", "/v1/plan-series", {
      id: series,
      title: "월세",
      category: "fixed",
      rrule: monthlyRrule(-1),
      start: addDays(today, -40),
    });
    return series;
  };
  const occurrences = async (from: string, to: string) =>
    (await send("QUERY", "/v1/plan-series/expand", { from, to })).body.data.items;

  test("an occurrence done is dated `today` from the server's rule, early when its day has not come", async () => {
    const series = await start();
    const last = addDays(`${addDays(today, 40).slice(0, 8)}01`, -1);
    const done = await send("POST", `/v1/plan-series/${series}/occurrences/${last}/complete`, {
      today,
    });
    expect(done.status).toBe(200);
    const [shown] = await occurrences(last, last);
    expect(shown).toMatchObject({
      outcome: "done",
      ...(last > today ? { doneOn: today, early: true } : {}),
    });
  });

  test("deleting a repeat ends it yesterday and keeps what was done today", async () => {
    const series = await start();
    const next = addDays(`${addDays(today, 40).slice(0, 8)}01`, -1);
    await send("POST", `/v1/plan-series/${series}/occurrences/${next}/complete`, { today });
    const ended = await send("DELETE", `/v1/plan-series/${series}`, { today });
    expect(ended.body.data["until"]).toBe(addDays(today, -1));
    const kept = await occurrences(today, addDays(today, 90));
    expect(kept.map((o) => o["originalDate"])).toEqual(next >= today ? [next] : []);
    const again = await send("DELETE", `/v1/plan-series/${series}`, { today });
    expect(again.body.error.code).toBe("PLAN_SERIES_NOT_FOUND");
  });

  test("an occurrence taken out for one day leaves the others", async () => {
    const series = await start();
    const all = await occurrences(today, addDays(today, 70));
    expect(all.length).toBeGreaterThan(1);
    await send(
      "POST",
      `/v1/plan-series/${series}/occurrences/${String(all[0]?.["originalDate"])}/exclude`,
      {},
    );
    const left = await occurrences(today, addDays(today, 70));
    expect(left.map((o) => o["originalDate"])).toEqual(all.slice(1).map((o) => o["originalDate"]));
  });
});

describe("the account", () => {
  test("the invites are an operator's", async () => {
    expect((await send("GET", "/v1/invites")).body.error.code).toBe("ACCESS_DENIED");
    expect((await send("GET", "/v1/whoami")).body.data).toMatchObject({ operator: false });
  });
});
