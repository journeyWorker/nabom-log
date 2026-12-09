import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { field, parseJsonc } from "../lib/jsonc.ts";
import { startD1 } from "../test-support/d1.ts";

const config = (name: string) =>
  parseJsonc(readFileSync(join(import.meta.dirname, "../../apps/api", name), "utf8"));

test("account.qa-run.07 — the QA migration config names only the dev D1", () => {
  const worker = config("wrangler.jsonc");
  const qa = config("wrangler.qa-migrations.jsonc");
  const dev = field(worker, "d1_databases");
  const production = field(field(field(worker, "env"), "production"), "d1_databases");
  const target = field(qa, "d1_databases");
  expect(Array.isArray(dev) && dev.length).toBe(1);
  expect(Array.isArray(production) && production.length).toBe(1);
  expect(Array.isArray(target) && target.length).toBe(1);
  const devBinding: unknown = Array.isArray(dev) ? dev[0] : undefined;
  const prodBinding: unknown = Array.isArray(production) ? production[0] : undefined;
  const qaBinding: unknown = Array.isArray(target) ? target[0] : undefined;
  expect(field(qaBinding, "database_name")).toBe("nabom-log-dev");
  expect(field(qaBinding, "database_id")).toBe(field(devBinding, "database_id"));
  expect(field(qaBinding, "database_id")).not.toBe(field(prodBinding, "database_id"));
  expect(field(qaBinding, "database_name")).not.toBe(field(prodBinding, "database_name"));
  expect(field(qaBinding, "migrations_table")).toBe("qa_migrations");
  expect(field(qaBinding, "migrations_dir")).toBe("../../packages/adapters/migrations-qa");
  expect(field(qa, "env")).toBeUndefined();
});

test("account.qa-run.07 — only QA fixture databases get QA tables", async () => {
  for (const qa of [false, true]) {
    const fixture = await startD1(`qa-migration-boundary-${qa}`, { qa });
    try {
      const { results } = await fixture.db
        .prepare(
          "SELECT name FROM sqlite_schema WHERE type = 'table' AND name GLOB 'qa_*' ORDER BY name",
        )
        .all<{ name: string }>();
      expect(results.map(({ name }) => name)).toEqual(qa ? ["qa_run_personas", "qa_runs"] : []);
    } finally {
      await fixture.dispose();
    }
  }
});
