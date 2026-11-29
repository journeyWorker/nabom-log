import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { complete as completeDay, monthOf, plan } from "./insight-support.ts";
import { as, itemId, journalOf, MONTH, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

interface Item {
  id: string;
  title: string;
  category: string;
  memo?: string;
  placement: { kind: string; on?: string };
  outcome: string;
  doneOn?: string;
  early?: boolean;
  movedTo?: unknown;
  movedFrom?: { id: string; on?: string };
}

type Who = { readonly id: string; readonly cookie: string };

const addSomeday = (p: Who, title: string, category?: string, id = itemId()) =>
  as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    placement: { kind: "someday" },
    ...(category === undefined ? {} : { category }),
  });

/** The someday list as the to-do tab reads it: what has no day and was not put on one. */
const waiting = async (p: Who): Promise<Array<Item>> =>
  (
    await as(api, p.cookie).query("/v1/plan-items", {
      where: { placement: "someday", moved: false },
    })
  ).body.data.items;

/** The circle pressed: the to-do is done where it is, on the list with no day. */
const check = (p: Who, id: string, key = uuid7()) =>
  as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, { today: TODAY }, key);

/** Why a plan item conflict was refused: what a screen picks its sentence by. */
const reasonOf = (reply: {
  readonly body: {
    readonly error: { readonly code: string; readonly details?: { readonly reason: string } };
  };
}) => reply.body.error.details?.reason;

const monthItems = async (p: Who): Promise<Array<Item>> =>
  (await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items;

describe("the to-do tab: a to-do with no day", () => {
  test("schedule.todo.01: three to-dos written one after another are three lines in order and none asks for a day", async () => {
    const p = await person(api, boss, "td1");
    for (const title of ["빨래", "전화", "택배"]) {
      const made = await addSomeday(p, title);
      expect(made.status).toBe(200);
      expect(made.body.data).toMatchObject({
        title,
        category: "todo",
        placement: { kind: "someday" },
        outcome: "open",
      });
      expect(made.body.data).not.toHaveProperty("when");
    }
    expect((await waiting(p)).map((item) => item.title)).toEqual(["빨래", "전화", "택배"]);
    expect(await monthItems(p)).toEqual([]);
  });

  test("schedule.todo.02: an appointment, an important or fixed plan and an event cannot be written with no day", async () => {
    const p = await person(api, boss, "td2");
    for (const category of ["appointment", "important", "fixed", "anniversary"]) {
      const refused = await addSomeday(p, "날짜 없는 것", category);
      expect(refused.status).toBe(400);
      expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/category" });
    }
    expect(await waiting(p)).toEqual([]);
    expect((await journalOf(api, p.id)).filter((row) => row.type.startsWith("schedule/"))).toEqual(
      [],
    );
    // the same plans written on a day are fine
    const onDay = await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "생일",
      category: "anniversary",
      placement: { kind: "date", on: "2026-12-01" },
    });
    expect(onDay.status).toBe(200);
  });

  test("schedule.todo.03: checking a to-do with no day makes it a done line that stays on the list, with no day, and the day and the month have nothing of it", async () => {
    const p = await person(api, boss, "td3");
    const id: string = (await addSomeday(p, "빨래")).body.data.id;
    await addSomeday(p, "남는 일");
    const done = await check(p, id);
    expect(done.status).toBe(200);
    // the answer is the same item, done where it was
    expect(done.body.data).toMatchObject({
      id,
      title: "빨래",
      category: "todo",
      placement: { kind: "someday" },
      outcome: "done",
    });
    expect(done.body.data).not.toHaveProperty("doneOn");
    expect(done.body.data).not.toHaveProperty("early");
    expect(done.body.data).not.toHaveProperty("movedTo");
    const listed = await waiting(p);
    expect(listed.map((item) => `${item.title}:${item.outcome}`)).toEqual([
      "빨래:done",
      "남는 일:open",
    ]);
    // no day and no month of the calendar has it, and nothing was put on today
    expect(await monthItems(p)).toEqual([]);
    const all = (await as(api, p.cookie).query("/v1/plan-items", {})).body.data
      .items as Array<Item>;
    expect(all).toHaveLength(2);
  });

  test("schedule.todo.04: the done is one fact on the someday list, and a retry or a second check writes nothing more", async () => {
    const p = await person(api, boss, "td4");
    const id: string = (await addSomeday(p, "한 번만")).body.data.id;
    const before = await journalOf(api, p.id);
    const key = uuid7();
    const first = await check(p, id, key);
    expect(first.status).toBe(200);
    const written = (await journalOf(api, p.id)).slice(before.length);
    expect(written.map((row) => row.type)).toEqual(["schedule/ItemDone"]);
    const again = await check(p, id, key);
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual(first.body.data);
    // another press, as another command: the item is done already, so nothing is written
    expect((await check(p, id)).status).toBe(200);
    expect(await journalOf(api, p.id)).toHaveLength(before.length + 1);
  });

  test("schedule.todo.05: a to-do checked with no day is in no plan and no acorn: the month's plan numbers stay and its to-do count grows", async () => {
    const p = await person(api, boss, "td5");
    const dated = await plan(api, p, "2026-11-10", "계획한 일");
    await completeDay(api, p, dated);
    const open = await plan(api, p, "2026-11-12", "못 한 일");
    expect(open).toBeDefined();
    const before = await monthOf(api, p, "2026-11");
    expect(before).toMatchObject({ planned: 2, done: 1, open: 1, bonus: 0, todos: 0 });
    const id: string = (await addSomeday(p, "계획에 없던 일")).body.data.id;
    expect((await check(p, id)).status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toMatchObject({
      planned: 2,
      done: 1,
      open: 1,
      bonus: 0,
      todos: 1,
    });
    // the month it was checked in, and no other
    expect(await monthOf(api, p, "2026-12")).toMatchObject({ planned: 0, bonus: 0, todos: 0 });
  });

  test("schedule.todo.06: a to-do that is moved on or is not there cannot be checked and nothing is written", async () => {
    const p = await person(api, boss, "td6");
    const id: string = (await addSomeday(p, "옮길 일")).body.data.id;
    const moved = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: { kind: "date", on: "2026-12-01" },
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    const before = (await journalOf(api, p.id)).length;
    const gone = await check(p, id);
    expect(gone.status).toBe(409);
    expect(reasonOf(gone)).toBe("moved");
    const none = await check(p, itemId());
    expect(none.status).toBe(404);
    // a check that names a field the contract does not have is refused at the door
    const old = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, {
      today: TODAY,
      newId: itemId(),
    });
    expect(old.status).toBe(400);
    expect((await journalOf(api, p.id)).length).toBe(before);
  });

  test("schedule.todo.07: undoing the check opens the same line where it was, and the day and the numbers have nothing of it", async () => {
    const p = await person(api, boss, "td7");
    const first: string = (await addSomeday(p, "앞의 줄")).body.data.id;
    const id: string = (await addSomeday(p, "되돌릴 일")).body.data.id;
    const month = await monthOf(api, p, "2026-11");
    expect((await check(p, id)).status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toMatchObject({ todos: 1 });
    const undone = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/reopen`, {});
    expect(undone.status).toBe(200);
    expect(undone.body.data).toMatchObject({ id, outcome: "open", placement: { kind: "someday" } });
    expect(undone.body.data).not.toHaveProperty("doneOn");
    expect((await waiting(p)).map((item) => `${item.id}:${item.outcome}`)).toEqual([
      `${first}:open`,
      `${id}:open`,
    ]);
    expect(await monthItems(p)).toEqual([]);
    expect(await monthOf(api, p, "2026-11")).toEqual(month);
    // and it can be checked again
    expect((await check(p, id)).status).toBe(200);
  });

  test("schedule.todo.08: a to-do that is done cannot be put on a day any more than a plan that is done, and the one opened again can be", async () => {
    const p = await person(api, boss, "td8");
    const id: string = (await addSomeday(p, "끝낸 일")).body.data.id;
    expect((await check(p, id)).status).toBe(200);
    const put = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: { kind: "date", on: "2026-12-01" },
      today: TODAY,
    });
    expect(put.status).toBe(409);
    expect(reasonOf(put)).toBe("done");
    expect((await waiting(p)).map((item) => item.outcome)).toEqual(["done"]);
    const reopened = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/reopen`, {});
    expect(reopened.status).toBe(200);
    const placed = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: { kind: "date", on: "2026-12-01" },
      today: TODAY,
    });
    expect(placed.status).toBe(200);
    expect(placed.body.data).toMatchObject({ outcome: "open", placement: { on: "2026-12-01" } });
  });

  test("schedule.todo.09: a note on a to-do is kept, and a to-do that was discarded is a 404 the next time", async () => {
    const p = await person(api, boss, "td9");
    const id: string = (await addSomeday(p, "메모할 일")).body.data.id;
    const noted = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${id}`, {
      memo: "첫 줄\n둘째 줄",
    });
    expect(noted.status).toBe(200);
    expect((await waiting(p))[0]).toMatchObject({ memo: "첫 줄\n둘째 줄" });
    const gone = await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`, {});
    expect(gone.status).toBe(200);
    expect(await waiting(p)).toEqual([]);
    const missing = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${id}`, { memo: "x" });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
  });

  test("schedule.todo.10: a to-do on a day can be made a plan, and what has no day stays a to-do", async () => {
    const p = await person(api, boss, "td10");
    const dated = await plan(api, p, "2026-12-02", "날짜 있는 할 일");
    const made = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${dated}`, {
      category: "appointment",
    });
    expect(made.status).toBe(200);
    expect(made.body.data.category).toBe("appointment");
    const event = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${dated}`, {
      category: "anniversary",
    });
    expect(event.status).toBe(200);
    // a plan or an event cannot be put on the someday list
    const away = await as(api, p.cookie).write("POST", `/v1/plan-items/${dated}/move`, {
      newId: itemId(),
      to: { kind: "someday" },
      today: TODAY,
    });
    expect(away.status).toBe(400);
    expect(away.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/category" });
    // a to-do with no day cannot be made a plan before it has a day
    const waitingOne: string = (await addSomeday(p, "날짜 없는 할 일")).body.data.id;
    const refused = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${waitingOne}`, {
      category: "important",
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/category" });
    expect((await waiting(p)).map((item) => item.category)).toEqual(["todo"]);
    // a to-do postponed to someday is still a to-do and goes there
    const todo = await plan(api, p, "2026-12-03", "미룰 할 일");
    const postponed = await as(api, p.cookie).write("POST", `/v1/plan-items/${todo}/move`, {
      newId: itemId(),
      to: { kind: "someday" },
      today: TODAY,
    });
    expect(postponed.status).toBe(200);
  });
});
