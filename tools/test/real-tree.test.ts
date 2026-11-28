/**
 * The two scenarios that run on a copy of this checkout: the checks, and the seeded violations. Neither runs in the
 * checkout itself: a seed writes files into the tree it runs in, and a test run (`vp test run`) must never put files
 * into, or take files out of, the tree of a person or an agent working in it. The copy is made by
 * `tools/lib/scratch-checkout.ts` (every tracked and untracked-not-ignored file as it is now, dependencies installed
 * afresh) and removed after.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, test } from "vite-plus/test";
import { withScratchCheckout } from "../lib/scratch-checkout.ts";

const REPO = resolve(import.meta.dirname, "..", "..");
const FIVE_MINUTES = 300_000;

const bun = (cwd: string, ...args: ReadonlyArray<string>) => {
  const run = spawnSync("bun", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
};

test(
  "app.checks.01: a clean checkout passes bun run check with every check run",
  () =>
    withScratchCheckout(REPO, async (root) => {
      const { status, output } = bun(root, "tools/check.ts");
      expect(output).toContain("check: all 7 checks passed");
      for (const step of [
        "typecheck",
        "lint",
        "fmt:check",
        "check:arch",
        "check:workerd",
        "check:fsd",
        "gen:check",
      ])
        expect(output).toMatch(new RegExp(`ok\\s+${step}`));
      expect(status).toBe(0);
    }),
  FIVE_MINUTES,
);

test(
  "app.seeded.01: every seeded violation makes its check fail and name the rule",
  () => {
    // it makes its own scratch copy
    const { status, output } = bun(REPO, "tools/seeded-violations.ts");
    expect(output).toContain("every check fails on its seeded violation");
    expect(output).not.toContain("MISS");
    expect(status).toBe(0);
  },
  FIVE_MINUTES * 2,
);
