import { arrange, type JournalFact, replay } from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { exported, restored } from "./data-support.ts";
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

const DAY = "2026-11-26";
const NEXT = "2026-11-27";

const add = async (p: Who, title: string, on: string | undefined = DAY): Promise<string> => {
  const id = itemId();
  const made = await as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    placement: on === undefined ? { kind: "someday" } : { kind: "date", on },
  });
  if (made.status !== 200) throw new Error(`no plan: ${JSON.stringify(made.body)}`);
  return id;
};

const reorder = (p: Who, list: string, order: ReadonlyArray<string>, key?: string) =>
  as(api, p.cookie).write("POST", "/v1/list-orders/reorder", { list, order, today: TODAY }, key);

const ordersOf = async (p: Who, where: unknown = {}) =>
  (await as(api, p.cookie).query("/v1/list-orders", { where })).body.data.items as ReadonlyArray<{
    list: string;
    order: ReadonlyArray<string>;
  }>;

/** The schedule's journal folded from its first event equals what the server keeps (ADR 0004 decision 7). */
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
  const folded = replay(facts);
  if (Result.isFailure(folded)) throw new Error(folded.failure);
  const kept = await ordersOf(p);
  expect(Object.fromEntries([...folded.success.orders])).toEqual(
    Object.fromEntries(kept.map((each) => [each.list, each.order])),
  );
};

describe("the order of a list (D100)", () => {
  test("schedule.list-order.01: a day's order is kept whole and read back, and the next day's is not touched", async () => {
    const p = await person(api, boss, "lo1");
    const [a, b, c] = [await add(p, "가"), await add(p, "나"), await add(p, "다")];
    const tomorrow = [await add(p, "라", NEXT), await add(p, "마", NEXT)];
    await reorder(p, `day:${NEXT}`, tomorrow.toReversed());
    const moved = await reorder(p, `day:${DAY}`, [c, a, b]);
    expect(moved.status).toBe(200);
    expect(moved.body.data).toEqual({ list: `day:${DAY}`, order: [c, a, b] });
    expect(moved.body.meta.scopes).toContain("schedule:month:2026-11");
    expect(await ordersOf(p, { list: `day:${DAY}` })).toEqual([
      { list: `day:${DAY}`, order: [c, a, b] },
    ]);
    // a month's orders are read by their days, and the other lists are read by name
    expect(
      (await ordersOf(p, { on: { $gte: "2026-11-01", $lte: "2026-11-30" } })).map((e) => e.list),
    ).toEqual([`day:${DAY}`, `day:${NEXT}`]);
    expect((await ordersOf(p, { list: `day:${NEXT}` }))[0]?.order).toEqual(tomorrow.toReversed());
    expect((await journalOf(api, p.id)).at(-1)?.type).toBe("schedule/ListReordered");
    // the same order again changes nothing
    await reorder(p, `day:${DAY}`, [c, a, b]);
    expect(
      (await journalOf(api, p.id)).filter((e) => e.type === "schedule/ListReordered"),
    ).toHaveLength(2);
    await expectFoldIsProjection(p);
  });

  test("schedule.list-order.02: an order that leaves rows out or names rows that are gone is taken as it is", async () => {
    const p = await person(api, boss, "lo2");
    const [a, b] = [await add(p, "가", undefined), await add(p, "나", undefined)];
    const gone = itemId();
    const taken = await reorder(p, "someday", [b, gone]);
    expect(taken.status).toBe(200);
    // a to-do written after the order stands after it, where the list is drawn (`arrange`)
    const later = await add(p, "우유 사기", undefined);
    const kept = (await ordersOf(p, { list: "someday" }))[0]?.order;
    expect(kept).toEqual([b, gone]);
    expect(arrange([a, b, later], kept, (id) => id)).toEqual([b, a, later]);
    await expectFoldIsProjection(p);
  });

  test("schedule.list-order.03: an order that names a row twice or more than 500 rows is refused and nothing is kept", async () => {
    const p = await person(api, boss, "lo3");
    const a = await add(p, "가");
    const twice = await reorder(p, `day:${DAY}`, [a, a]);
    expect(twice.status).toBe(400);
    expect(twice.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/order" });
    const many = Array.from({ length: 501 }, () => itemId());
    const long = await reorder(p, "upcoming", many);
    expect(long.status).toBe(400);
    expect(long.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/order" });
    const nameless = await reorder(p, "tomorrow", [a]);
    expect(nameless.status).toBe(400);
    expect(await ordersOf(p)).toEqual([]);
    expect((await journalOf(api, p.id)).map((e) => e.type)).toEqual(["schedule/ItemAdded"]);
  });

  test("schedule.list-order.04: of two devices the order sent last is kept, and another list's order is not touched", async () => {
    const p = await person(api, boss, "lo4");
    const [a, b, c] = [await add(p, "가"), await add(p, "나"), await add(p, "다")];
    const parent = await add(p, "생일");
    const [x, y] = [await add(p, "선물", undefined), await add(p, "케이크", undefined)];
    for (const child of [x, y])
      await as(api, p.cookie).write("POST", `/v1/plan-items/${child}/attach`, {
        parent: { kind: "item", id: parent },
      });
    await reorder(p, `children:${parent}`, [y, x]);
    await reorder(p, `day:${DAY}`, [b, a, c]);
    await reorder(p, `day:${DAY}`, [c, b, a]);
    expect((await ordersOf(p, { list: `day:${DAY}` }))[0]?.order).toEqual([c, b, a]);
    expect((await ordersOf(p, { list: `children:${parent}` }))[0]?.order).toEqual([y, x]);
    // the same write sent again (a retry of the first device) is answered as it was and keeps the later order
    const key = uuid7();
    await reorder(p, "someday", [x, y], key);
    await reorder(p, "someday", [y, x]);
    expect((await reorder(p, "someday", [x, y], key)).status).toBe(200);
    expect((await ordersOf(p, { list: "someday" }))[0]?.order).toEqual([y, x]);
    await expectFoldIsProjection(p);
  });

  test("schedule.list-order.05: the routines and the emotions take an order that leaves some out: the rest stand after them", async () => {
    const p = await person(api, boss, "lo5");
    const routine = async (name: string) => {
      const id = `rtn_${uuid7()}`;
      await as(api, p.cookie).write("POST", "/v1/routines", {
        id,
        name,
        color: "green",
        days: [],
        today: TODAY,
      });
      return id;
    };
    const [a, b, c] = [await routine("가"), await routine("나"), await routine("다")];
    const two = await as(api, p.cookie).write("POST", "/v1/routines/reorder", {
      order: [c, `rtn_${uuid7()}`, a],
      today: TODAY,
    });
    expect(two.status).toBe(200);
    expect(two.body.data.order).toEqual([c, a, b]);
    const routines = (await as(api, p.cookie).query("/v1/routines", {})).body.data.items;
    expect(routines.map((each: { id: string }) => each.id)).toEqual([c, a, b]);
    const emotions = (await as(api, p.cookie).query("/v1/emotions", {})).body.data.items.map(
      (each: { id: string }) => each.id,
    );
    const last = emotions.at(-1);
    const moved = await as(api, p.cookie).write("POST", "/v1/emotions/reorder", {
      order: [last],
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.data.order).toEqual([last, ...emotions.slice(0, -1)]);
    const twice = await as(api, p.cookie).write("POST", "/v1/routines/reorder", {
      order: [a, a],
      today: TODAY,
    });
    expect(twice.status).toBe(400);
    expect(twice.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/order" });
  });

  test("schedule.list-order.06: a token that only reads cannot put a list in order", async () => {
    const p = await person(api, boss, "lo6");
    const a = await add(p, "가");
    const made = await as(api, p.cookie).write("POST", "/v1/tokens", {
      id: `tok_${uuid7()}`,
      name: "읽기",
      mode: "read",
    });
    const reader = as(api, undefined, { authorization: `Bearer ${made.body.data.secret}` });
    const denied = await reader.write("POST", "/v1/list-orders/reorder", {
      list: `day:${DAY}`,
      order: [a],
      today: TODAY,
    });
    expect(denied.status).toBe(403);
    expect((await reader.query("/v1/list-orders", {})).status).toBe(200);
    expect(await ordersOf(p)).toEqual([]);
  });

  test("schedule.list-order.07: an export carries the orders, and a restore brings them back", async () => {
    const p = await person(api, boss, "lo7");
    const [a, b] = [await add(p, "가"), await add(p, "나")];
    await reorder(p, `day:${DAY}`, [b, a]);
    const { text } = await exported(api, p);
    const bundle = JSON.parse(text) as {
      snapshot: { schedule: { orders: ReadonlyArray<unknown> } };
    };
    expect(bundle.snapshot.schedule.orders).toEqual([{ list: `day:${DAY}`, order: [b, a] }]);
    const other = await person(api, boss, "lo7b");
    await restored(api, other, text);
    expect(await ordersOf(other)).toEqual([{ list: `day:${DAY}`, order: [b, a] }]);
  });
});
