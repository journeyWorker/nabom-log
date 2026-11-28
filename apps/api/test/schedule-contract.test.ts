import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { atDay, complete, plan, postpone } from "./insight-support.ts";
import { as, itemId, person, TODAY } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

describe("what a screen reads of a refusal and of a page", () => {
  test("schedule.contract.01: a refused change names the reason, so a screen can choose its sentence", async () => {
    const p = await person(api, boss, "sc1");
    const reasonOf = (reply: {
      status: number;
      body: { error: { code: string; details?: { reason: string } } };
    }) => {
      expect(reply.status).toBe(409);
      expect(reply.body.error.code).toBe("PLAN_ITEM_CONFLICT");
      return reply.body.error.details?.reason;
    };
    const first = await plan(api, p, "2026-11-20");
    const moved = await atDay("2026-11-10", () =>
      postpone(api, p, first, "2026-11-22", "2026-11-10"),
    );
    expect(reasonOf(await complete(api, p, first))).toBe("moved");
    const end = moved.body.data.id;
    const done = await complete(api, p, end);
    expect(done.status).toBe(200);
    const again = await postpone(api, p, end, "2026-11-30", TODAY);
    expect(reasonOf(again)).toBe("done");
    const reverted = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${first}/revert-move`,
      {},
    );
    expect(reasonOf(reverted)).toBe("chain-done");
    const notMoved = await plan(api, p, "2026-11-21");
    const back = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${notMoved}/revert-move`,
      {},
    );
    expect(reasonOf(back)).toBe("not-moved");
    const exists = await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: notMoved,
      title: "다른 제목",
      placement: { kind: "date", on: "2026-11-21" },
    });
    expect(reasonOf(exists)).toBe("exists");
    // other failures carry no details
    const missing = await as(api, p.cookie).write("POST", `/v1/plan-items/${itemId()}/complete`, {
      today: TODAY,
    });
    expect(missing.status).toBe(404);
    expect(missing.body.error).not.toHaveProperty("details");
  });

  test("schedule.contract.02: with no sort named, plans of days and of someday are read in one order and a page at a time reaches every one", async () => {
    const p = await person(api, boss, "sc2");
    const ids = [
      await plan(api, p, "2026-11-03"),
      await plan(api, p, "2026-11-05"),
      await plan(api, p, "2026-11-04"),
    ];
    for (let n = 0; n < 3; n += 1) {
      const id = itemId();
      await as(api, p.cookie).write("POST", "/v1/plan-items", {
        id,
        title: `언젠가 ${n}`,
        placement: { kind: "someday" },
      });
      ids.push(id);
    }
    const seen: Array<string> = [];
    let cursor: string | undefined;
    for (let page = 0; page < 8; page += 1) {
      const got = await as(api, p.cookie).query(
        "/v1/plan-items",
        {},
        `?limit=2${cursor === undefined ? "" : `&cursor=${cursor}`}`,
      );
      expect(got.status).toBe(200);
      for (const item of got.body.data.items) seen.push(item.id);
      cursor = got.body.data.nextCursor;
      if (cursor === undefined) break;
    }
    expect(seen.toSorted()).toEqual(ids.toSorted());
    expect(new Set(seen).size).toBe(6);
    const sorted = await as(api, p.cookie).query("/v1/plan-items", {
      sort: [{ field: "on", dir: "desc" }],
    });
    // the days from the latest, then the someday plans (no day), each of a tie in the order of their ids
    expect(sorted.body.data.items.map((item: { id: string }) => item.id)).toEqual([
      ids[1],
      ids[2],
      ids[0],
      ...ids.slice(3).toSorted(),
    ]);
  });
});
