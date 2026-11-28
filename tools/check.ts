/**
 * `bun run check`: every check of the repo, in one command; CI runs the same one.
 *
 *   bun run check               # this repo
 *   bun run check --root <dir>  # another tree (the tests check a scratch one)
 *
 * Each step is the package.json script of the same name, run from the root with its output passed through. A step
 * whose script is not configured fails by name (`check not configured: lint`) and the others still run. Exit 0 =
 * every step passed, 1 = a step failed or is not configured.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { field, isRecord } from "./lib/jsonc.ts";

/** The checks, in the order they run. The name is the package.json script. */
export const STEPS = [
  "typecheck",
  "lint",
  "fmt:check",
  "check:arch",
  "check:workerd",
  "check:fsd",
  "gen:check",
] as const;

export type StepResult =
  | { readonly step: string; readonly status: "passed"; readonly seconds: number }
  | {
      readonly step: string;
      readonly status: "failed";
      readonly seconds: number;
      readonly exit: number | null;
    }
  | { readonly step: string; readonly status: "not-configured" };

const configuredScripts = (root: string): Readonly<Record<string, unknown>> => {
  const scripts = field(JSON.parse(readFileSync(join(root, "package.json"), "utf8")), "scripts");
  return isRecord(scripts) ? scripts : {};
};

export function runChecks(root: string): ReadonlyArray<StepResult> {
  const scripts = configuredScripts(root);
  return STEPS.map((step): StepResult => {
    if (typeof scripts[step] !== "string") {
      console.log(`check not configured: ${step}`);
      return { step, status: "not-configured" };
    }
    console.log(`\n> ${step}`);
    const started = Date.now();
    const run = spawnSync("bun", ["run", step], { cwd: root, stdio: "inherit" });
    const seconds = (Date.now() - started) / 1000;
    return run.status === 0
      ? { step, status: "passed", seconds }
      : { step, status: "failed", seconds, exit: run.status };
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const rootArgument = rootIndex === -1 ? undefined : args[rootIndex + 1];
  const root =
    rootArgument === undefined ? resolve(import.meta.dirname, "..") : resolve(rootArgument);
  const results = runChecks(root);
  console.log("\ncheck:");
  for (const result of results) {
    if (result.status === "passed")
      console.log(`  ok       ${result.step} (${result.seconds.toFixed(1)}s)`);
    else if (result.status === "failed")
      console.log(
        `  FAILED   ${result.step} (exit ${String(result.exit)}, ${result.seconds.toFixed(1)}s)`,
      );
    else console.log(`  MISSING  ${result.step}: check not configured: ${result.step}`);
  }
  const bad = results.filter((result) => result.status !== "passed");
  console.log(
    bad.length === 0
      ? `check: all ${results.length} checks passed`
      : `check: ${bad.length} of ${results.length} did not pass: ${bad.map((result) => result.step).join(", ")}`,
  );
  process.exit(bad.length === 0 ? 0 : 1);
}
