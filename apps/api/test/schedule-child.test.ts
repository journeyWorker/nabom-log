import { type JournalFact, parentKey, replay } from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { monthOf } from "./insight-support.ts";
import { as, copyRows, itemId, journalOf, person, TODAY, uuid7 } from "./support.ts";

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
  title: string;
  category: string;
  placement: { kind: string; on?: string };
  when?: { kind: string; start?: string; end?: string };
  outcome: string;
  movedTo?: unknown;
  movedFrom?: { id: string };
  chainRoot?: string;
  parent?: { kind: string; id?: string; seriesId?: string; originalDate?: string };
}

const SOMEDAY = { kind: "someday" } as const;

/** A plan or an event on a day: what a to-do hangs on. */
const addPlan = async (p: Who, on: string, title: string, category = "appointment") => {
  const id = itemId();
  const made = await as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    category,
    placement: { kind: "date", on },
  });
  expect(made.status).toBe(200);
  return id;
};

const hang = (
  p: Who,
  parent: unknown,
  title: string,
  extra: Record<string, unknown> = {},
  id = itemId(),
) =>
  as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    placement: SOMEDAY,
    parent,
    ...extra,
  });

const onItem = (id: string) => ({ kind: "item", id }) as const;

/** What hangs on a key, as a screen asks for it. */
const hanging = async (p: Who, key: string): Promise<Array<Item>> =>
  (await as(api, p.cookie).query("/v1/plan-items", { where: { parent: { $eq: key } } })).body.data
    .items;

/** The ones that were not moved on: what is shown as the to-dos of a plan. */
const alive = (items: ReadonlyArray<Item>) => items.filter((item) => item.movedTo === undefined);

const waiting = async (p: Who): Promise<Array<Item>> =>
  (
    await as(api, p.cookie).query("/v1/plan-items", {
      where: { placement: "someday", moved: false, parent: { $exists: false } },
    })
  ).body.data.items;

const placeOn = (p: Who, id: string, on: string, when?: unknown, newId = itemId()) =>
  as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
    newId,
    to: { kind: "date", on },
    ...(when === undefined ? {} : { when }),
    today: TODAY,
  });

/** Folding the person's journal from its first event gives the rows the projection holds: what hangs on what, and what is a bonus. */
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
  const folded = [...world.success.items.values()]
    .map((item) => ({
      id: item.id,
      parent_root: item.parent === undefined ? null : parentKey(item.parent),
      moved: item.movedTo === undefined ? 0 : 1,
    }))
    .toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const stored = (
    await api.db
      .prepare("SELECT id, parent_root, moved FROM plan_items WHERE owner = ? ORDER BY id")
      .bind(p.id)
      .all()
  ).results;
  expect(stored).toEqual(folded);
};

const types = async (p: Who) => (await journalOf(api, p.id)).map((row) => row.type);

describe("to-dos that hang on a plan or an event", () => {
  test("schedule.child.01: four to-dos written under an event are four lines in order, with no day, and are not on the someday list", async () => {
    const p = await person(api, boss, "ch1");
    const event = await addPlan(p, "2026-12-20", "똥구리 생일", "anniversary");
    for (const title of ["선물 고르기", "케이크 예약", "카드 쓰기", "식당 예약"]) {
      const made = await hang(p, onItem(event), title);
      expect(made.status).toBe(200);
      expect(made.body.data).toMatchObject({
        title,
        category: "todo",
        placement: SOMEDAY,
        parent: onItem(event),
      });
    }
    expect((await hanging(p, event)).map((item) => item.title)).toEqual([
      "선물 고르기",
      "케이크 예약",
      "카드 쓰기",
      "식당 예약",
    ]);
    // a free to-do is on the list, one that hangs is not
    const free = await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "혼자 있는 할 일",
      placement: SOMEDAY,
    });
    expect((await waiting(p)).map((item) => item.id)).toEqual([free.body.data.id]);
    // only the event is in its month: the to-dos have no day
    const december = await as(api, p.cookie).query("/v1/plan-items", {
      where: { on: { $gte: "2026-12-01", $lte: "2026-12-31" } },
    });
    expect(december.body.data.items.map((item: Item) => item.id)).toEqual([event]);
  });

  test("schedule.child.02: the fifty-first to-do on one plan is refused with its reason and the fifty stay", async () => {
    const p = await person(api, boss, "ch2");
    const event = await addPlan(p, "2026-12-20", "많은 준비", "anniversary");
    const first = itemId();
    expect((await hang(p, onItem(event), "준비 1", {}, first)).status).toBe(200);
    // the first 49 are the one hung and its copies; the 50th is hung and taken
    const row = await api.db.prepare("SELECT * FROM plan_items WHERE id = ?").bind(first).first();
    await copyRows(api, "plan_items", row, 48, () => ({ id: itemId() }));
    expect((await hang(p, onItem(event), "준비 50")).status).toBe(200);
    const before = (await journalOf(api, p.id)).length;
    const over = await hang(p, onItem(event), "쉰한 번째");
    expect(over.status).toBe(400);
    expect(over.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/parent" });
    expect(over.body.error.message).toContain("fifty");
    expect((await journalOf(api, p.id)).length).toBe(before);
    expect(alive(await hanging(p, event))).toHaveLength(50);
    // another plan has its own fifty
    const other = await addPlan(p, "2026-12-21", "다른 일정");
    expect((await hang(p, onItem(other), "하나")).status).toBe(200);
  });

  test("schedule.child.03: only a to-do hangs and only a plan or an event is hung on, and a parent that is not there is refused", async () => {
    const p = await person(api, boss, "ch3");
    const event = await addPlan(p, "2026-12-20", "행사", "anniversary");
    const todo = await addPlan(p, "2026-12-20", "날짜 있는 할 일", "todo");
    const gone = await addPlan(p, "2026-12-22", "지울 일정");
    await as(api, p.cookie).write("DELETE", `/v1/plan-items/${gone}`, {});
    const before = (await journalOf(api, p.id)).length;
    const refusals: ReadonlyArray<readonly [string, unknown, Record<string, unknown>]> = [
      ["일정이 일정에 딸림", onItem(event), { category: "appointment" }],
      ["이벤트가 이벤트에 딸림", onItem(event), { category: "anniversary" }],
      ["할 일에 딸림", onItem(todo), {}],
      ["없는 일정", onItem(`itm_${uuid7()}`), {}],
      ["지운 일정", onItem(gone), {}],
      [
        "없는 반복",
        { kind: "occurrence", seriesId: `ser_${uuid7()}`, originalDate: "2026-12-21" },
        {},
      ],
    ];
    for (const [name, parent, extra] of refusals) {
      const refused = await hang(p, parent, name, extra);
      expect(refused.status, name).toBe(400);
      expect(refused.body.error, name).toMatchObject({ code: "INPUT_INVALID", field: "/parent" });
    }
    expect((await journalOf(api, p.id)).length).toBe(before);
    expect(await hanging(p, event)).toEqual([]);
    // the same to-do without the parent is fine
    expect((await hang(p, onItem(event), "된다")).status).toBe(200);
  });

  test("schedule.child.04: checking a to-do that hangs leaves the plan as it was, and checking the plan leaves the to-dos", async () => {
    const p = await person(api, boss, "ch4");
    const event = await addPlan(p, "2026-11-25", "오늘 일정");
    const ids: Array<string> = [];
    for (const title of ["하나", "둘", "셋"])
      ids.push((await hang(p, onItem(event), title)).body.data.id);
    // checking a to-do with no day leaves it done today, still hanging on the plan
    const checked = await as(api, p.cookie).write("POST", `/v1/plan-items/${ids[0]}/complete`, {
      today: TODAY,
    });
    expect(checked.status).toBe(200);
    expect(checked.body.data).toMatchObject({ outcome: "done", parent: onItem(event) });
    const shown = alive(await hanging(p, event));
    expect(shown.map((item) => item.outcome).toSorted()).toEqual(["done", "open", "open"]);
    const day = async () =>
      (await as(api, p.cookie).query("/v1/plan-items", { where: { on: { $eq: TODAY } } })).body.data
        .items as Array<Item>;
    expect((await day()).find((item) => item.id === event)?.outcome).toBe("open");
    // checking the plan does not check what hangs on it
    const done = await as(api, p.cookie).write("POST", `/v1/plan-items/${event}/complete`, {
      today: TODAY,
    });
    expect(done.status).toBe(200);
    expect(
      alive(await hanging(p, event))
        .map((item) => item.outcome)
        .toSorted(),
    ).toEqual(["done", "open", "open"]);
    // and the plan stays done when the last of them is checked
    for (const id of ids.slice(1))
      await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, {
        today: TODAY,
        newId: itemId(),
      });
    expect((await day()).find((item) => item.id === event)?.outcome).toBe("done");
  });

  test("schedule.child.05: a to-do is put on a day at a time on its own, still hanging on its plan, and is in that day's plan", async () => {
    const p = await person(api, boss, "ch5");
    const event = await addPlan(p, "2026-12-20", "생일", "anniversary");
    const gift: string = (await hang(p, onItem(event), "선물 고르기")).body.data.id;
    await hang(p, onItem(event), "카드 쓰기");
    const before = await monthOf(api, p, "2026-11");
    const placed = await placeOn(p, gift, TODAY, { kind: "timed", start: "14:00", end: "15:00" });
    expect(placed.status).toBe(200);
    expect(placed.body.data).toMatchObject({
      title: "선물 고르기",
      placement: { kind: "date", on: TODAY },
      when: { kind: "timed", start: "14:00", end: "15:00" },
      parent: onItem(event),
      outcome: "open",
    });
    const today = (
      await as(api, p.cookie).query("/v1/plan-items", { where: { on: { $eq: TODAY } } })
    ).body.data.items as Array<Item>;
    expect(today.map((item) => item.title)).toEqual(["선물 고르기"]);
    // the one put on a day is in the day's plan, the one that is not is in none
    const after = await monthOf(api, p, "2026-11");
    expect(after.planned).toBe(before.planned + 1);
    expect(after.open).toBe(before.open + 1);
    expect(
      alive(await hanging(p, event))
        .map((item) => item.title)
        .toSorted(),
    ).toEqual(["선물 고르기", "카드 쓰기"]);
    // a day without a time is the day alone
    const second = await placeOn(
      p,
      (await hanging(p, event)).find((item) => item.title === "카드 쓰기")?.id ?? "",
      "2026-12-18",
    );
    expect(second.status).toBe(200);
    expect(second.body.data).not.toHaveProperty("when");
  });

  test("schedule.child.06: a time that ends before it starts, a time with no day, and a past day are refused and the to-do stays where it was", async () => {
    const p = await person(api, boss, "ch6");
    const event = await addPlan(p, "2026-12-20", "행사", "anniversary");
    const id: string = (await hang(p, onItem(event), "놓을 일")).body.data.id;
    const before = (await journalOf(api, p.id)).length;
    const backwards = await placeOn(p, id, "2026-12-05", {
      kind: "timed",
      start: "15:00",
      end: "14:00",
    });
    expect(backwards.status).toBe(400);
    expect(backwards.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/when/end" });
    const noDay = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: SOMEDAY,
      when: { kind: "timed", start: "14:00" },
      today: TODAY,
    });
    expect(noDay.status).toBe(400);
    const past = await placeOn(p, id, "2026-11-20", { kind: "timed", start: "14:00" });
    expect(past.status).toBe(400);
    expect(past.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/to" });
    expect((await journalOf(api, p.id)).length).toBe(before);
    expect(alive(await hanging(p, event))).toMatchObject([{ id, placement: SOMEDAY }]);
  });

  test("schedule.child.07: discarding a plan lets its to-dos go together with it, and they stay where they were", async () => {
    const p = await person(api, boss, "ch7");
    const event = await addPlan(p, "2026-12-20", "지울 일정");
    const waitingOne: string = (await hang(p, onItem(event), "언젠가에 있는 것")).body.data.id;
    const placedRoot: string = (await hang(p, onItem(event), "놓은 것")).body.data.id;
    const placed = await placeOn(p, placedRoot, "2026-12-05", { kind: "timed", start: "14:00" });
    const placedId: string = placed.body.data.id;
    const before = (await types(p)).length;
    const gone = await as(api, p.cookie).write("DELETE", `/v1/plan-items/${event}`, {});
    expect(gone.status).toBe(200);
    // one write: the plan is discarded and each to-do (the one put on a day has a trace that hangs too) is let go
    const written = (await types(p)).slice(before);
    expect(written[0]).toBe("schedule/ItemDiscarded");
    expect(written.slice(1)).toEqual(Array(3).fill("schedule/ItemDetached"));
    expect(await hanging(p, event)).toEqual([]);
    expect((await waiting(p)).map((item) => item.id)).toEqual([waitingOne]);
    const december = (
      await as(api, p.cookie).query("/v1/plan-items", {
        where: { on: { $gte: "2026-12-01", $lte: "2026-12-31" } },
      })
    ).body.data.items as Array<Item>;
    expect(december.find((item) => item.id === placedId)).toMatchObject({
      placement: { kind: "date", on: "2026-12-05" },
    });
    expect(december.find((item) => item.id === placedId)).not.toHaveProperty("parent");
    // a plan that is not there is a 404 and nothing is let go
    const again = await as(api, p.cookie).write("DELETE", `/v1/plan-items/${event}`, {});
    expect(again.status).toBe(404);
    expect((await types(p)).length).toBe(before + 4);
    await expectFoldIsProjection(p);
  });

  test("schedule.child.08: postponing a plan takes its to-dos with it, and a to-do can hang on the postponed plan by any of its ids", async () => {
    const p = await person(api, boss, "ch8");
    const first = await addPlan(p, "2026-12-10", "미룰 일정");
    const childId: string = (await hang(p, onItem(first), "딸린 것")).body.data.id;
    const moved = await as(api, p.cookie).write("POST", `/v1/plan-items/${first}/move`, {
      newId: itemId(),
      to: { kind: "date", on: "2026-12-12" },
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    const second: string = moved.body.data.id;
    expect(moved.body.data.chainRoot).toBe(first);
    // the to-do still hangs, by the first plan of the chain, and has not moved
    expect(alive(await hanging(p, first))).toMatchObject([{ id: childId, parent: onItem(first) }]);
    // asked by the postponed plan's id, a new to-do hangs on the same chain
    const more = await hang(p, onItem(second), "미룬 뒤에 적은 것");
    expect(more.status).toBe(200);
    expect(more.body.data.parent).toEqual(onItem(first));
    expect(alive(await hanging(p, first))).toHaveLength(2);
    // giving the postponement back keeps them
    const back = await as(api, p.cookie).write("POST", `/v1/plan-items/${first}/revert-move`, {});
    expect(back.status).toBe(200);
    expect(alive(await hanging(p, first))).toHaveLength(2);
    await expectFoldIsProjection(p);
  });

  test("schedule.child.09: a to-do hangs on one day of a repeat, and is let go when that day is taken out or the repeat no longer makes it", async () => {
    const p = await person(api, boss, "ch9");
    const series = `ser_${uuid7()}`;
    const made = await as(api, p.cookie).write("POST", "/v1/plan-series", {
      id: series,
      title: "독서 모임",
      category: "appointment",
      rrule: "FREQ=WEEKLY;BYDAY=MO",
      start: "2026-12-07",
    });
    expect(made.status).toBe(200);
    const on = (date: string) => ({ kind: "occurrence", seriesId: series, originalDate: date });
    const a: string = (await hang(p, on("2026-12-14"), "책 읽기")).body.data.id;
    const b: string = (await hang(p, on("2026-12-21"), "질문 적기")).body.data.id;
    const c: string = (await hang(p, on("2026-12-28"), "간식")).body.data.id;
    expect(alive(await hanging(p, `${series}/2026-12-14`)).map((item) => item.id)).toEqual([a]);
    // a day the rule does not make, and the repeat as a whole, are not parents
    const tuesday = await hang(p, on("2026-12-15"), "화요일");
    expect(tuesday.status).toBe(400);
    expect(tuesday.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/parent" });
    const whole = await hang(p, onItem(series), "반복 전체");
    expect(whole.status).toBe(400);
    expect(whole.body.error.code).toBe("INPUT_INVALID");
    // taking out one day lets its to-do go; the other days keep theirs
    const out = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-series/${series}/occurrences/2026-12-14/exclude`,
      {},
    );
    expect(out.status).toBe(200);
    expect(await hanging(p, `${series}/2026-12-14`)).toEqual([]);
    expect((await waiting(p)).map((item) => item.id)).toEqual([a]);
    // ending the repeat from a day on lets go the to-dos of the days it no longer makes
    const ended = await as(api, p.cookie).write("DELETE", `/v1/plan-series/${series}`, {
      today: TODAY,
      scope: "following",
      from: "2026-12-28",
    });
    expect(ended.status).toBe(200);
    expect(await hanging(p, `${series}/2026-12-28`)).toEqual([]);
    expect(alive(await hanging(p, `${series}/2026-12-21`)).map((item) => item.id)).toEqual([b]);
    expect((await waiting(p)).map((item) => item.id).toSorted()).toEqual([a, c].toSorted());
    await expectFoldIsProjection(p);
  });

  test("schedule.child.10: a to-do is moved to another plan or let go, and letting go of one that hangs on nothing changes nothing", async () => {
    const p = await person(api, boss, "ch10");
    const one = await addPlan(p, "2026-12-20", "하나");
    const two = await addPlan(p, "2026-12-21", "둘", "anniversary");
    const id: string = (await hang(p, onItem(one), "옮길 것")).body.data.id;
    const attach = (parent: unknown) =>
      as(api, p.cookie).write("POST", `/v1/plan-items/${id}/attach`, { parent });
    const moved = await attach(onItem(two));
    expect(moved.status).toBe(200);
    expect(moved.body.data.parent).toEqual(onItem(two));
    expect(await hanging(p, one)).toEqual([]);
    expect(alive(await hanging(p, two)).map((item) => item.id)).toEqual([id]);
    // hanging on the one it hangs on is nothing new
    const before = (await journalOf(api, p.id)).length;
    expect((await attach(onItem(two))).status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(before);
    const free = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/detach`, {});
    expect(free.status).toBe(200);
    expect(free.body.data).not.toHaveProperty("parent");
    expect((await waiting(p)).map((item) => item.id)).toEqual([id]);
    const again = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/detach`, {});
    expect(again.status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(before + 1);
    // a missing to-do, and a to-do on a parent that is not there
    const missing = await as(api, p.cookie).write("POST", `/v1/plan-items/${itemId()}/detach`, {});
    expect(missing.status).toBe(404);
    const nowhere = await attach(onItem(`itm_${uuid7()}`));
    expect(nowhere.status).toBe(400);
    expect(nowhere.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/parent" });
  });

  test("schedule.child.11: a plan with to-dos hanging on it does not become a to-do, and a to-do that hangs does not become a plan", async () => {
    const p = await person(api, boss, "ch11");
    const event = await addPlan(p, "2026-12-20", "행사", "anniversary");
    const child: string = (await hang(p, onItem(event), "딸린 것")).body.data.id;
    const asTodo = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${event}`, {
      category: "todo",
    });
    expect(asTodo.status).toBe(400);
    expect(asTodo.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/category" });
    const asPlan = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${child}`, {
      category: "important",
    });
    expect(asPlan.status).toBe(400);
    expect(asPlan.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/parent" });
    // an event that has none can be a to-do, and a plan changes to another kind of plan
    const bare = await addPlan(p, "2026-12-22", "혼자");
    const kind = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${event}`, {
      category: "important",
    });
    expect(kind.status).toBe(200);
    expect(
      (await as(api, p.cookie).write("PATCH", `/v1/plan-items/${bare}`, { category: "todo" }))
        .status,
    ).toBe(200);
    expect(alive(await hanging(p, event))).toHaveLength(1);
  });

  test("schedule.child.13: a to-do that was checked writes nothing when it is checked again and a plan that is not there cannot have its to-do checked, and what hangs stays as it was", async () => {
    const p = await person(api, boss, "ch13");
    const event = await addPlan(p, "2026-12-20", "행사", "anniversary");
    const id: string = (await hang(p, onItem(event), "한 번만")).body.data.id;
    const check = (target: string) =>
      as(api, p.cookie).write("POST", `/v1/plan-items/${target}/complete`, { today: TODAY });
    expect((await check(id)).status).toBe(200);
    const before = (await journalOf(api, p.id)).length;
    // ticked again: nothing more is written
    const again = await check(id);
    expect(again.status).toBe(200);
    const missing = await check(itemId());
    expect(missing.status).toBe(404);
    expect((await journalOf(api, p.id)).length).toBe(before);
    expect(alive(await hanging(p, event)).map((item) => item.outcome)).toEqual(["done"]);
  });
});
