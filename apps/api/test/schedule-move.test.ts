import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, journalOf, MONTH, person, TODAY } from "./support.ts";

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
  outcome: string;
  placement: { kind: string; on?: string };
  movedTo?: { kind: string; on?: string };
  movedFrom?: { id: string; on?: string };
  chainRootOn?: string;
  doneOn?: string;
}

const add = (cookie: string, on: string, title = "미룰 일") => {
  const id = itemId();
  return as(api, cookie)
    .write("POST", "/v1/plan-items", { id, title, placement: { kind: "date", on } })
    .then(() => id);
};

const move = (cookie: string, id: string, to: unknown, newId = itemId(), today = TODAY) =>
  as(api, cookie).write("POST", `/v1/plan-items/${id}/move`, { newId, to, today });

const month = async (cookie: string): Promise<Array<Item>> =>
  (await as(api, cookie).query("/v1/plan-items", MONTH)).body.data.items;

const someday = async (cookie: string): Promise<Array<Item>> =>
  (
    await as(api, cookie).query("/v1/plan-items", {
      where: { placement: "someday", moved: false },
    })
  ).body.data.items;

const date = (on: string) => ({ kind: "date", on });
const SOMEDAY = { kind: "someday" };

describe("postponing", () => {
  test("schedule.move.01: postponing today's plan to tomorrow leaves a trace and makes an open plan tomorrow", async () => {
    const p = await person(api, boss, "move1");
    const id = await add(p.cookie, TODAY);
    const made = await move(p.cookie, id, date("2026-11-26"));
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({
      outcome: "open",
      placement: { kind: "date", on: "2026-11-26" },
      movedFrom: { id, on: TODAY },
    });
    const items = await month(p.cookie);
    expect(items.find((item) => item.id === id)?.movedTo).toEqual(date("2026-11-26"));
    expect(items.find((item) => item.id === made.body.data.id)?.movedTo).toBeUndefined();
    expect((await journalOf(api, p.id)).at(-1)).toEqual({
      type: "schedule/ItemMoved",
      cause: "change",
    });
    expect(made.body.meta.scopes).toEqual(["schedule:month:2026-11"]);
  });

  test("schedule.move.02: undoing at once is recorded as a correction and leaves no trace", async () => {
    const p = await person(api, boss, "move2");
    const id = await add(p.cookie, TODAY);
    const newId = itemId();
    await move(p.cookie, id, date("2026-11-26"), newId);
    const undone = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/revert-move`, {
      correction: true,
    });
    expect(undone.status).toBe(200);
    const items = await month(p.cookie);
    expect(items.map((item) => item.id)).toEqual([id]);
    expect(items[0]?.movedTo).toBeUndefined();
    expect(await journalOf(api, p.id)).toEqual([
      { type: "schedule/ItemAdded", cause: null },
      { type: "schedule/ItemMoved", cause: "change" },
      { type: "schedule/MoveChainReverted", cause: "correction" },
    ]);
  });

  test("schedule.move.03: a past day and a missing destination are refused and nothing changes", async () => {
    const p = await person(api, boss, "move3");
    const id = await add(p.cookie, TODAY);
    const past = await move(p.cookie, id, date("2026-11-24"));
    expect(past.status).toBe(400);
    expect(past.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/to" });
    const none = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      today: TODAY,
    });
    expect(none.status).toBe(400);
    expect((await month(p.cookie)).map((item) => item.id)).toEqual([id]);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual(["schedule/ItemAdded"]);
  });

  test("schedule.move.04: three postponements leave a trace on every day passed and one open end", async () => {
    const p = await person(api, boss, "move4");
    const first = await add(p.cookie, "2026-11-25");
    const second = itemId();
    const third = itemId();
    const fourth = itemId();
    await move(p.cookie, first, date("2026-11-26"), second);
    await move(p.cookie, second, date("2026-11-27"), third);
    await move(p.cookie, third, SOMEDAY, fourth);
    const items = await month(p.cookie);
    expect(
      items
        .filter((item) => item.movedTo !== undefined)
        .map((item) => item.id)
        .sort(),
    ).toEqual([first, second, third].sort());
    expect(items.filter((item) => item.movedTo === undefined).map((item) => item.id)).toEqual([]);
    const end = (await someday(p.cookie))[0];
    expect(end).toMatchObject({ id: fourth, chainRootOn: "2026-11-25" });
    const trace = await move(p.cookie, first, date("2026-11-30"));
    expect(trace.status).toBe(409);
  });

  test("schedule.move.05: postponing a plan that was discarded is 404", async () => {
    const p = await person(api, boss, "move5");
    const id = await add(p.cookie, TODAY);
    await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`);
    const gone = await move(p.cookie, id, date("2026-11-26"));
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
  });
});

describe("giving a postponement back", () => {
  test("schedule.move.06: a chain whose end is open is given back whole and the journal keeps it", async () => {
    const p = await person(api, boss, "move6");
    const first = await add(p.cookie, "2026-11-25");
    const second = itemId();
    const third = itemId();
    await move(p.cookie, first, date("2026-11-26"), second);
    await move(p.cookie, second, date("2026-11-28"), third);
    const undone = await as(api, p.cookie).write("POST", `/v1/plan-items/${first}/revert-move`, {});
    expect(undone.status).toBe(200);
    const items = await month(p.cookie);
    expect(items.map((item) => item.id)).toEqual([first]);
    expect(items[0]?.movedTo).toBeUndefined();
    expect((await journalOf(api, p.id)).map((row) => [row.type, row.cause])).toEqual([
      ["schedule/ItemAdded", null],
      ["schedule/ItemMoved", "change"],
      ["schedule/ItemMoved", "change"],
      ["schedule/MoveChainReverted", "change"],
    ]);
    const again = await as(api, p.cookie).write("POST", `/v1/plan-items/${first}/revert-move`, {});
    expect(again.status).toBe(409);
  });

  test("schedule.move.07: a chain whose end is done is not given back", async () => {
    const p = await person(api, boss, "move7");
    const first = await add(p.cookie, "2026-11-25");
    const second = itemId();
    await move(p.cookie, first, date("2026-11-26"), second);
    await as(api, p.cookie).write("POST", `/v1/plan-items/${second}/complete`, { today: TODAY });
    const refused = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${first}/revert-move`,
      {},
    );
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("PLAN_ITEM_CONFLICT");
    const items = await month(p.cookie);
    expect(items.find((item) => item.id === first)?.movedTo).toEqual(date("2026-11-26"));
    expect(items.find((item) => item.id === second)?.outcome).toBe("done");
  });

  test("schedule.move.08: the plan that was made knows where it came from, and the same day is refused", async () => {
    const p = await person(api, boss, "move8");
    const id = await add(p.cookie, "2026-11-25");
    const made = await move(p.cookie, id, date("2026-11-27"));
    expect(made.body.data).toMatchObject({
      movedFrom: { id, on: "2026-11-25" },
      chainRootOn: "2026-11-25",
    });
    const onDay = await add(p.cookie, "2026-11-29");
    const sameDay = await move(p.cookie, onDay, date("2026-11-29"));
    expect(sameDay.status).toBe(400);
    expect(sameDay.body.error.field).toBe("/to");
  });
});

describe("what stays", () => {
  test("schedule.move.09: a plan that was postponed cannot be discarded while its chain is there", async () => {
    const p = await person(api, boss, "move9");
    const id = await add(p.cookie, TODAY);
    await move(p.cookie, id, date("2026-11-26"));
    const refused = await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("PLAN_ITEM_CONFLICT");
    expect((await month(p.cookie)).map((item) => item.id)).toHaveLength(2);
    await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/revert-move`, {});
    expect((await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`)).status).toBe(200);
  });
});

describe("changing the day of a plan in place", () => {
  test("schedule.move.10: a plan cannot be put on a day that has passed by changing it: it is refused as a move is, and the past stays as it was", async () => {
    const p = await person(api, boss, "move10");
    const id = await add(p.cookie, "2026-11-27");
    const past = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${id}`, {
      placement: { kind: "date", on: "2026-11-24" },
      today: TODAY,
    });
    expect(past.status).toBe(400);
    expect(past.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/to" });
    const rows = await month(p.cookie);
    expect(rows.map((item) => item.placement.on)).toEqual(["2026-11-27"]);
    // the day of today and a day after it are taken
    const later = await as(api, p.cookie).write("PATCH", `/v1/plan-items/${id}`, {
      placement: { kind: "date", on: TODAY },
      today: TODAY,
    });
    expect(later.status).toBe(200);
  });
});
