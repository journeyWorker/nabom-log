import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { account, app } from "@nabom/application";
import { contractOperations, defineProductSetup, specsOf } from "@nabom/contract";
import { defineApp } from "@nabom/kernel";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { testBindings } from "../../../tools/test-support/api.ts";
import { startD1 } from "../../../tools/test-support/d1.ts";
import { webHandlerOf } from "../src/app-layer.ts";

const ROOT = resolve(import.meta.dirname, "../../..");

const d1 = startD1("plugins-test");
afterAll(async () => {
  await (await d1).dispose();
});

describe("plugins", () => {
  test("app.plugins.01: without a plugin in the setup its route and its operation are gone", async () => {
    const smaller = defineProductSetup({ account: {}, app: {} });
    const chosen = defineApp({ setup: smaller, plugins: [account(), app()], profile: "T1" });
    const web = webHandlerOf(chosen, testBindings((await d1).db, (await d1).media));
    const status = await web.handler(new Request("http://x/v1/status"));
    const trial = await web.handler(new Request("http://x/v1/trial-items"));
    await web.dispose();
    expect(status.status).toBe(200);
    expect(trial.status).toBe(404);
    expect((await trial.json<Body>()).error.code).toBe("ROUTE_NOT_FOUND");
    const names = contractOperations(specsOf(smaller)).map((operation) => operation.name);
    expect(names).toEqual([
      "tokens.list",
      "tokens.create",
      "tokens.delete",
      "invites.list",
      "invites.create",
      "invites.delete",
      "whoami",
      "feedback-reports.list",
      "feedback-reports.create",
      "status",
    ]);
  });

  test("app.plugins.02: a setup and a plugins array that disagree do not compile", () => {
    const run = spawnSync(
      join(ROOT, "node_modules/.bin/tsc"),
      ["--noEmit", "-p", join(ROOT, "apps/api/test/fixtures/tsconfig.json")],
      {
        cwd: ROOT,
        encoding: "utf8",
      },
    );
    expect(run.status).not.toBe(0);
    expect(`${run.stdout}${run.stderr}`).toContain("the setup and the plugins array disagree");
  });
});

interface Body {
  readonly error: { readonly code: string };
}
