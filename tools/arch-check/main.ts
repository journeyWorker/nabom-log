/**
 * `bun run check:arch`: the structure rules (rules.ts) plus every rule of .dependency-cruiser.cjs.
 *
 *   bun run check:arch                  # all rules + depcruise on this repo
 *   bun run check:arch --root <dir>     # another tree (the tests and the seeds check scratch trees)
 *   bun run check:arch --no-depcruise   # structure rules only
 *
 * Prints `<rule>: <path>:<line> <message>` per finding. Exit 0 = pass, 1 = findings, 2 = the check could not run
 * (a cruise that analysed no TypeScript, a tree with no sources: never a pass).
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { Schema } from "effect";
import { field } from "../lib/jsonc.ts";
import { layerCruiseRules } from "./layers.ts";
import { RULES, type Violation } from "./rules.ts";
import { loadSources, SourceUnreadable } from "./source.ts";

const REPO = resolve(import.meta.dirname, "..", "..");

export class CheckUnavailable extends Schema.TaggedError<CheckUnavailable>()("CheckUnavailable", {
  message: Schema.String,
}) {}

interface Cruise {
  readonly typescript: number;
  readonly violations: ReadonlyArray<Violation>;
}

const asArray = (value: unknown): ReadonlyArray<unknown> => (Array.isArray(value) ? value : []);

/** Reads depcruise's JSON. Zero cruised .ts files or an unreadable answer = the check did not run. */
export function readCruise(stdout: string, stderr: string): Cruise {
  if (stderr.includes("missing-typescript-transpiler"))
    throw new CheckUnavailable({
      message: "dependency-cruiser could not load TypeScript: every rule would pass vacuously",
    });
  let decoded: unknown;
  try {
    decoded = JSON.parse(stdout);
  } catch {
    throw new CheckUnavailable({
      message: `dependency-cruiser printed no readable JSON:\n${stderr || stdout.slice(0, 2000)}`,
    });
  }
  const modules = asArray(field(decoded, "modules"));
  const typescript = modules.filter((module) => {
    const source = field(module, "source");
    return typeof source === "string" && /\.tsx?$/.test(source);
  }).length;
  if (typescript === 0)
    throw new CheckUnavailable({
      message: `dependency-cruiser cruised 0 TypeScript modules (${modules.length} in total)`,
    });
  const violations = asArray(field(field(decoded, "summary"), "violations")).map(
    (violation): Violation => {
      const from = field(violation, "from");
      const to = field(violation, "to");
      const rule = field(field(violation, "rule"), "name");
      const cycle = asArray(field(violation, "cycle"))
        .map((step) => field(step, "name"))
        .filter((step): step is string => typeof step === "string");
      return {
        rule: typeof rule === "string" ? rule : "dependency-cruiser",
        path: typeof from === "string" ? from : "(unknown)",
        line: 0,
        message:
          cycle.length > 0
            ? `is in the cycle ${[...cycle, ...cycle.slice(0, 1)].join(" -> ")}`
            : `imports ${typeof to === "string" ? to : "(unknown)"}`,
      };
    },
  );
  return { typescript, violations };
}

function cruise(root: string): Cruise {
  const targets = ["packages", "apps"].filter((dir) => existsSync(join(root, dir)));
  if (targets.length === 0)
    throw new CheckUnavailable({ message: `no packages/ or apps/ under ${root}` });
  let rules: string;
  try {
    rules = JSON.stringify(layerCruiseRules(join(REPO, ".agent-packs.yaml")));
  } catch (cause) {
    throw new CheckUnavailable({ message: `cannot compile workspace layers: ${String(cause)}` });
  }
  const result = spawnSync(
    "node",
    [
      join(REPO, "node_modules/dependency-cruiser/bin/dependency-cruiser.mjs"),
      "--config",
      join(REPO, ".dependency-cruiser.cjs"),
      "--output-type",
      "json",
      ...targets,
    ],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, NABOM_LAYER_RULES: rules },
    },
  );
  if (result.error !== undefined || (result.status !== 0 && result.stdout.length === 0))
    throw new CheckUnavailable({
      message: `dependency-cruiser did not run: ${result.error?.message ?? result.stderr}`,
    });
  return readCruise(result.stdout, result.stderr);
}

export function check(root: string, options: { readonly depcruise: boolean }) {
  let sources;
  try {
    sources = loadSources(root);
  } catch (error) {
    if (error instanceof SourceUnreadable) throw new CheckUnavailable({ message: error.message });
    throw error;
  }
  if (sources.length === 0)
    throw new CheckUnavailable({
      message: `no TypeScript sources under ${root}/packages, apps or tools`,
    });
  const violations = RULES.flatMap((rule) => rule.run(sources, { root }));
  const cruised = options.depcruise ? cruise(root) : undefined;
  return {
    sources: sources.length,
    typescript: cruised?.typescript ?? 0,
    violations: [...violations, ...(cruised?.violations ?? [])],
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const rootArgument = rootIndex === -1 ? undefined : args[rootIndex + 1];
  if (rootIndex !== -1 && rootArgument === undefined) {
    console.error("check:arch: --root needs a directory");
    process.exit(2);
  }
  const root = rootArgument === undefined ? REPO : resolve(rootArgument);
  try {
    const result = check(root, { depcruise: !args.includes("--no-depcruise") });
    for (const found of result.violations)
      console.log(
        `${found.rule}: ${found.path}${found.line > 0 ? `:${found.line}` : ""} ${found.message}`,
      );
    console.log(
      `check:arch: ${result.sources} source files, ${result.typescript} modules cruised, ${result.violations.length} violation(s)`,
    );
    process.exit(result.violations.length === 0 ? 0 : 1);
  } catch (error) {
    if (error instanceof CheckUnavailable) {
      console.error(`check:arch could not run: ${error.message}`);
      process.exit(2);
    }
    throw error;
  }
}
