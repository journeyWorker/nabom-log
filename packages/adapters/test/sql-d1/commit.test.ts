import { afterAll, beforeAll, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Miniflare } from "miniflare";
import { cases, runCase } from "./cases.ts";
import { migrationStatements } from "./migrations.ts";

// The cases run on the D1 of miniflare (the workerd the catalog pins) with the repo's own migration files applied.
let mf: Miniflare;
let db: D1Database;

beforeAll(async () => {
  mf = new Miniflare({
    workers: [
      {
        config: {
          name: "suite",
          compatibilityDate: "2026-11-17",
          manifest: {
            mainModule: "index.js",
            modules: { "index.js": { type: "esm", contents: "export default {}" } },
          },
          env: { DB: { type: "d1", id: "nabom-log-test" } },
        },
      },
    ],
  });
  db = await mf.getD1Database("DB");
  for (const statement of migrationStatements()) await db.prepare(statement).run();
});

afterAll(async () => {
  await mf.dispose();
});

for (const item of cases) {
  it.live(item.name, () =>
    Effect.gen(function* () {
      const report = yield* runCase(item, db);
      yield* Effect.sync(() =>
        console.log(`${item.name.slice(0, 13)} ${report.ms} ms: ${report.detail}`),
      );
      expect(report.detail).toBeTypeOf("string");
      expect(report.ok, report.detail).toBe(true);
    }),
  );
}
