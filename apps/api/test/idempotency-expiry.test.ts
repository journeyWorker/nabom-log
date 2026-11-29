import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { FIXED_NOW, signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { clockAt, DAY_MS } from "./data-support.ts";
import { as, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const keysOf = async (owner: string): Promise<number> =>
  (
    await api.db
      .prepare("SELECT count(*) AS n FROM idempotency WHERE owner = ?")
      .bind(owner)
      .first<{ n: number }>()
  )?.n ?? 0;

describe("what commands answered is kept ninety days", () => {
  test("data.keys.01: the daily run deletes the answers past their ninety days, a batch at a time, and leaves the others and the journal", async () => {
    const p = await person(api, boss, "keys1");
    for (const text of ["하나", "둘", "셋"])
      expect(
        (
          await as(api, p.cookie).write(
            "POST",
            `/v1/days/${TODAY}/line`,
            { text, today: TODAY },
            uuid7(FIXED_NOW),
          )
        ).status,
      ).toBe(200);
    const kept = await keysOf(p.id);
    expect(kept).toBeGreaterThanOrEqual(3);
    const journalBefore = (
      await api.db
        .prepare("SELECT count(*) AS n FROM journal WHERE owner = ?")
        .bind(p.id)
        .first<{ n: number }>()
    )?.n;
    // eighty-nine days on nothing is past its days; ninety-one days on all of it is, a batch of two at a time
    expect((await clockAt(FIXED_NOW + 89 * DAY_MS, () => api.runDaily({ keys: 2 }))).keys).toBe(0);
    const first = await clockAt(FIXED_NOW + 91 * DAY_MS, () => api.runDaily({ keys: 2 }));
    expect(first.keys).toBe(2);
    const second = await clockAt(FIXED_NOW + 91 * DAY_MS, () => api.runDaily({ keys: 2 }));
    expect(second.keys).toBeGreaterThan(0);
    const left = await clockAt(FIXED_NOW + 91 * DAY_MS, () => api.runDaily({ keys: 1000 }));
    expect(left.keys).toBeGreaterThanOrEqual(0);
    expect(await keysOf(p.id)).toBe(0);
    // the journal is not touched: it is the record, the answers are only for a retry
    expect(
      (
        await api.db
          .prepare("SELECT count(*) AS n FROM journal WHERE owner = ?")
          .bind(p.id)
          .first<{ n: number }>()
      )?.n,
    ).toBe(journalBefore);
  });
});
