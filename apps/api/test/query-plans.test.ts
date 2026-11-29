import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { startApi, type StartedApi } from "../../../tools/test-support/api.ts";

let api: StartedApi;

beforeAll(async () => {
  api = await startApi();
});
afterAll(async () => {
  await api.close();
});

/** What D1 says it will do for a statement: one line for each table it reads. */
const planOf = async (sql: string, params: ReadonlyArray<string | number>): Promise<string> =>
  (
    await api.db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind(...params)
      .all<{ detail: string }>()
  ).results
    .map((row) => row.detail)
    .join("\n");

describe("the reads that every run or every restore makes", () => {
  test("data.index.01: the Cron's places of outdoor plans, a restore's held events and the clean-up of answers read by an index, not the whole table", async () => {
    const outdoor = await planOf(
      'SELECT DISTINCT "place_region" FROM "plan_items" WHERE ("outdoor" = ? AND "outcome" = ? AND "on" <= ? AND ("on" >= ? OR "end_on" >= ?))',
      [1, "open", "2026-12-01", "2026-11-29", "2026-11-29"],
    );
    expect(outdoor).toContain("plan_items_outdoor_on");
    expect(outdoor).not.toMatch(/SCAN plan_items(?! USING)/);
    const repeats = await planOf(
      'SELECT DISTINCT "place_region" FROM "plan_series" WHERE ("outdoor" = ? AND "start" <= ?)',
      [1, "2026-12-01"],
    );
    expect(repeats).toContain("plan_series_outdoor_start");
    const held = await planOf('SELECT "id" FROM "journal" WHERE ("owner" = ? AND "id" IN (?, ?))', [
      "usr_a",
      "evt_1",
      "evt_2",
    ]);
    expect(held).toContain("journal_owner_id");
    const expired = await planOf(
      'DELETE FROM "idempotency" WHERE rowid IN (SELECT rowid FROM idempotency WHERE committed_at < ? LIMIT ?)',
      [1, 1000],
    );
    expect(expired).toContain("idempotency_committed_at");
    const done = await planOf(
      'SELECT "id" FROM "plan_items" WHERE ("owner" = ? AND "done_on" >= ? AND "done_on" <= ?)',
      ["usr_a", "2026-11-01", "2026-11-30"],
    );
    expect(done).toContain("plan_items_owner_done");
  });
});
