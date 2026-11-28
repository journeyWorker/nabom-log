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
  placement: { kind: string; on?: string };
  movedTo?: unknown;
  movedFrom?: { id: string; on?: string };
  chainRootOn?: string;
}

const addSomeday = (cookie: string, title: string, id = itemId()) =>
  as(api, cookie).write("POST", "/v1/plan-items", { id, title, placement: { kind: "someday" } });

const addDay = async (cookie: string, on: string, title = "날짜 일정") => {
  const id = itemId();
  await as(api, cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    placement: { kind: "date", on },
  });
  return id;
};

const waiting = async (
  cookie: string,
  search = "",
): Promise<{ items: Array<Item>; nextCursor?: string }> =>
  (
    await as(api, cookie).query(
      "/v1/plan-items",
      { where: { placement: "someday", moved: false } },
      search,
    )
  ).body.data;

const promote = (cookie: string, id: string, on: string) =>
  as(api, cookie).write("POST", `/v1/plan-items/${id}/move`, {
    newId: itemId(),
    to: { kind: "date", on },
    today: TODAY,
  });

describe("the someday list", () => {
  test("schedule.someday.01: the list gives the plans in the order they were written, the longest waiting first", async () => {
    const p = await person(api, boss, "sd1");
    for (const title of ["첫째", "둘째", "셋째"]) {
      const made = await addSomeday(p.cookie, title);
      expect(made.body.data.placement).toEqual({ kind: "someday" });
      expect(made.body.meta.scopes).toEqual(["schedule:someday"]);
    }
    expect((await waiting(p.cookie)).items.map((item) => item.title)).toEqual([
      "첫째",
      "둘째",
      "셋째",
    ]);
  });

  test("schedule.someday.02: a blank title is refused and the list does not change", async () => {
    const p = await person(api, boss, "sd2");
    const refused = await addSomeday(p.cookie, "   ");
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe("INPUT_INVALID");
    expect((await waiting(p.cookie)).items).toEqual([]);
  });

  test("schedule.someday.03: postponing a plan to someday lists it with the day it came from", async () => {
    const p = await person(api, boss, "sd3");
    const first = await addSomeday(p.cookie, "먼저 적은 일");
    const id = await addDay(p.cookie, "2026-11-25", "미뤄 온 일");
    const made = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: { kind: "someday" },
      today: TODAY,
    });
    expect(made.body.meta.scopes).toEqual(["schedule:month:2026-11", "schedule:someday"]);
    const list = (await waiting(p.cookie)).items;
    expect(list.map((item) => item.title)).toEqual(["먼저 적은 일", "미뤄 온 일"]);
    expect(first.body.data.id).toBe(list[0]?.id);
    expect(list[1]).toMatchObject({
      chainRootOn: "2026-11-25",
      movedFrom: { id, on: "2026-11-25" },
    });
    const month = (await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data
      .items as Array<Item>;
    expect(month.find((item) => item.id === id)?.movedTo).toEqual({ kind: "someday" });
  });

  test("schedule.someday.04: raising a plan to a day makes an open plan there and takes it off the list", async () => {
    const p = await person(api, boss, "sd4");
    const id: string = (await addSomeday(p.cookie, "올릴 일")).body.data.id;
    const raised = await promote(p.cookie, id, "2026-12-03");
    expect(raised.status).toBe(200);
    expect(raised.body.data).toMatchObject({
      outcome: "open",
      placement: { kind: "date", on: "2026-12-03" },
      movedFrom: { id },
    });
    expect(raised.body.data.movedFrom.on).toBeUndefined();
    expect((await waiting(p.cookie)).items).toEqual([]);
    const december = (
      await as(api, p.cookie).query("/v1/plan-items", {
        where: { on: { $gte: "2026-12-01", $lte: "2026-12-31" } },
      })
    ).body.data.items as Array<Item>;
    expect(december.map((item) => item.title)).toEqual(["올릴 일"]);
    const back = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/revert-move`, {
      correction: true,
    });
    expect(back.status).toBe(200);
    expect((await waiting(p.cookie)).items.map((item) => item.id)).toEqual([id]);
  });

  test("schedule.someday.05: a plan that was raised already cannot be raised again", async () => {
    const p = await person(api, boss, "sd5");
    const id: string = (await addSomeday(p.cookie, "한 번만")).body.data.id;
    await promote(p.cookie, id, "2026-12-03");
    const again = await promote(p.cookie, id, "2026-12-04");
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("PLAN_ITEM_CONFLICT");
    const toSomeday = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${(await addSomeday(p.cookie, "또")).body.data.id}/move`,
      { newId: itemId(), to: { kind: "someday" }, today: TODAY },
    );
    expect(toSomeday.status).toBe(400);
  });

  test("schedule.someday.06: discarding takes the plan off the list and the journal keeps it", async () => {
    const p = await person(api, boss, "sd6");
    const id: string = (await addSomeday(p.cookie, "버릴 일")).body.data.id;
    const gone = await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`);
    expect(gone.status).toBe(200);
    expect(gone.body.meta.scopes).toEqual(["schedule:someday"]);
    expect((await waiting(p.cookie)).items).toEqual([]);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "schedule/SomedayAdded",
      "schedule/ItemDiscarded",
    ]);
  });

  test("schedule.someday.07: discarding a plan again is 404", async () => {
    const p = await person(api, boss, "sd7");
    const id: string = (await addSomeday(p.cookie, "두 번")).body.data.id;
    await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`);
    const again = await as(api, p.cookie).write("DELETE", `/v1/plan-items/${id}`);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
  });

  test("schedule.someday.08: plans on the someday list are not in a month", async () => {
    const p = await person(api, boss, "sd8");
    await addDay(p.cookie, "2026-11-10");
    const ids: Array<string> = [];
    for (const title of ["a", "b", "c"]) ids.push((await addSomeday(p.cookie, title)).body.data.id);
    const month = (await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data
      .items as Array<Item>;
    expect(month.map((item) => item.title)).toEqual(["날짜 일정"]);
    expect(ids).toHaveLength(3);
  });
});

describe("what a suggestion reads", () => {
  test("schedule.suggest.01: the plans waiting longest come five at a time", async () => {
    const p = await person(api, boss, "sg1");
    for (const n of [1, 2, 3, 4, 5, 6, 7]) await addSomeday(p.cookie, `일 ${n}`);
    const first = await waiting(p.cookie, "?limit=5");
    expect(first.items.map((item) => item.title)).toEqual(["일 1", "일 2", "일 3", "일 4", "일 5"]);
    expect(first.nextCursor).toBeDefined();
    const rest = await waiting(
      p.cookie,
      `?limit=5&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
    );
    expect(rest.items.map((item) => item.title)).toEqual(["일 6", "일 7"]);
    expect(rest.nextCursor).toBeUndefined();
  });

  test("schedule.suggest.02: raising three plans one by one, the one deleted elsewhere is refused and the others are raised", async () => {
    const p = await person(api, boss, "sg2");
    const ids: Array<string> = [];
    for (const title of ["하나", "둘", "셋"])
      ids.push((await addSomeday(p.cookie, title)).body.data.id);
    await as(api, p.cookie).write("DELETE", `/v1/plan-items/${ids[1]}`);
    const replies = [];
    for (const id of ids) replies.push((await promote(p.cookie, id, "2026-12-10")).status);
    expect(replies).toEqual([200, 404, 200]);
    const december = (
      await as(api, p.cookie).query("/v1/plan-items", {
        where: { on: { $gte: "2026-12-01", $lte: "2026-12-31" } },
      })
    ).body.data.items as Array<Item>;
    expect(december.map((item) => item.title)).toEqual(["하나", "셋"]);
  });
});
