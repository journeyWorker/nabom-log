import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import {
  DATABASES,
  migrationCommands,
  pendingMigrationCommands,
  type Database,
} from "../lib/d1.ts";
import { waitingIn } from "../lib/deploy-guards.ts";
import { bin, ROOT } from "../lib/run.ts";
import { startD1 } from "../test-support/d1.ts";

/** `cf` on a local D1 kept in `state` (`--local`): what it printed. */
const localCf = (state: string, args: ReadonlyArray<string>): string => {
  const ran = spawnSync(bin("cf"), [...args, "--local", "--persist-to", state], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (ran.status !== 0) throw new Error(`cf ${args.join(" ")}:\n${ran.stdout}${ran.stderr}`);
  return ran.stdout;
};

/** The tables a database holds after the commands a deploy runs on it, on a local D1 of the test's own. */
const tablesAfterDeploy = (database: Database): string => {
  const state = mkdtempSync(join(tmpdir(), "nabom-d1-"));
  try {
    for (const command of migrationCommands(database)) localCf(state, command);
    return localCf(state, ["d1", "raw", database.id, "--sql", "SELECT name FROM sqlite_schema"]);
  } finally {
    rmSync(state, { recursive: true, force: true });
  }
};

test("account.qa-run.07 — a deploy puts the QA tables on the dev D1 only", () => {
  expect(DATABASES.dev.id).not.toBe(DATABASES.production.id);
  const dev = tablesAfterDeploy(DATABASES.dev);
  const production = tablesAfterDeploy(DATABASES.production);
  for (const tables of [dev, production]) expect(tables).toContain('"auth_user"');
  expect(dev).toContain('"qa_runs"');
  expect(production).not.toContain("qa_");
}, 120_000);

test("a deploy sees the migrations a D1 has not taken", () => {
  const state = mkdtempSync(join(tmpdir(), "nabom-d1-"));
  const waiting = () =>
    pendingMigrationCommands(DATABASES.production).map((command) =>
      waitingIn(localCf(state, command)),
    );
  try {
    expect(waiting()[0]?.length).toBeGreaterThan(0);
    for (const command of migrationCommands(DATABASES.production)) localCf(state, command);
    expect(waiting()).toEqual([[]]);
  } finally {
    rmSync(state, { recursive: true, force: true });
  }
}, 120_000);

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
