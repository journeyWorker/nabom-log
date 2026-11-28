import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { run } from "./run.ts";

const GATE = join(import.meta.dirname, "../../../tools/check-atip.ts");

test("app.cli.03: atip check L2 passes for the compiled nabom", async () => {
  const ran = await run([GATE]);
  expect(ran.stdout).toContain("passed");
  expect(ran.code).toBe(0);
}, 300_000);
