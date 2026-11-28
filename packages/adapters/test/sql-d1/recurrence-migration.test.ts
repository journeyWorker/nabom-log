import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { startD1, type StartedD1 } from "../../../../tools/test-support/d1.ts";
import { migrationFiles } from "./migrations.ts";

let d1: StartedD1;

beforeAll(async () => {
  d1 = await startD1("recurrence-migration", { migrate: false });
});
afterAll(async () => {
  await d1.dispose();
});

describe("the monthly repeats of the first version", () => {
  test("schedule.rule.15: they are written as rules once, on the same days, with what was recorded on them kept", async () => {
    const files = migrationFiles();
    const at = files.findIndex((file) => file.name.endsWith("_recurrence_rules"));
    expect(at).toBeGreaterThan(0);
    for (const file of files.slice(0, at))
      for (const statement of file.statements) await d1.db.prepare(statement).run();
    const insert = d1.db.prepare(
      "INSERT INTO plan_series (owner, id, title, category, by_month_day, start, until) VALUES ('usr_a', ?, ?, 'todo', ?, '2026-01-26', NULL)",
    );
    await d1.db.batch([
      insert.bind("ser_26", "26일", 26),
      insert.bind("ser_28", "28일", 28),
      insert.bind("ser_29", "29일", 29),
      insert.bind("ser_30", "30일", 30),
      insert.bind("ser_31", "31일", 31),
      insert.bind("ser_last", "말일", -1),
    ]);
    await d1.db
      .prepare(
        "INSERT INTO occurrence_overrides (owner, series_id, original_date, outcome, done_on, excluded) VALUES ('usr_a', 'ser_26', '2026-02-26', 'done', '2026-02-26', 0)",
      )
      .run();
    for (const statement of files[at]?.statements ?? []) await d1.db.prepare(statement).run();

    const rules = await d1.db
      .prepare("SELECT id, rrule FROM plan_series ORDER BY id")
      .all<{ id: string; rrule: string }>();
    expect(rules.results).toEqual([
      { id: "ser_26", rrule: "FREQ=MONTHLY;BYMONTHDAY=26" },
      { id: "ser_28", rrule: "FREQ=MONTHLY;BYMONTHDAY=28" },
      { id: "ser_29", rrule: "FREQ=MONTHLY;BYMONTHDAY=29,-1;BYSETPOS=1" },
      { id: "ser_30", rrule: "FREQ=MONTHLY;BYMONTHDAY=30,-1;BYSETPOS=1" },
      { id: "ser_31", rrule: "FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1" },
      { id: "ser_last", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1" },
    ]);
    const columns = await d1.db
      .prepare("SELECT name FROM pragma_table_info('plan_series')")
      .all<{ name: string }>();
    expect(columns.results.map((column) => column.name)).not.toContain("by_month_day");
    const kept = await d1.db
      .prepare("SELECT outcome, title FROM occurrence_overrides WHERE series_id = 'ser_26'")
      .all();
    expect(kept.results).toEqual([{ outcome: "done", title: null }]);
  });
});
