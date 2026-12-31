/**
 * Rules about files as a whole: how long a hand-written source file may be, and that tsc cannot be talked out of the
 * Effect language service's verdicts.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { field, parseJsonc } from "../lib/jsonc.ts";
import type { ArchRule, Violation } from "./rule.ts";
import { lineCount, listFiles } from "./source.ts";

export const MAX_FILE_LINES = 600;

/** Every hand-written source file (generated ones are not loaded) stays within the limit; there is no baseline. */
export const maxFileLines: ArchRule = {
  id: "max-file-lines",
  run: (sources) =>
    sources.flatMap((file) => {
      const lines = lineCount(file.text);
      return lines > MAX_FILE_LINES
        ? [
            {
              rule: "max-file-lines",
              path: file.path,
              line: MAX_FILE_LINES + 1,
              message: `${lines} lines (limit ${MAX_FILE_LINES}): split the file by responsibility`,
            },
          ]
        : [];
    }),
};

const PLUGIN = "@effect/language-service";
/** The diagnostics the repo gates on: each must make `tsc` exit non-zero. */
const REQUIRED_BLOCKING = [
  "floatingEffect",
  "outdatedApi",
  "missingEffectContext",
  "missingEffectError",
  "runEffectInsideEffect",
  "deterministicKeys",
  "schemaNumber",
];

const readTsconfig = (root: string, path: string): unknown =>
  parseJsonc(readFileSync(join(root, path), "utf8"));

/**
 * The `compilerOptions.plugins` that apply to a tsconfig: its own when it writes the member (which replaces the whole
 * list of what it extends), else those of what it extends, where the later entry wins. Only a path inside the checked
 * repository is followed: what a package ships is not a setting the repository holds.
 */
const appliedPlugins = (
  root: string,
  path: string,
  tsconfig: unknown,
  seen: ReadonlySet<string>,
): unknown => {
  const own = field(field(tsconfig, "compilerOptions"), "plugins");
  if (own !== undefined) return own;
  const extended = field(tsconfig, "extends");
  const bases: ReadonlyArray<unknown> = Array.isArray(extended) ? extended : [extended];
  for (const base of bases.toReversed()) {
    if (typeof base !== "string" || !/^\.\.?\//.test(base)) continue;
    const next = join(dirname(path), base.endsWith(".json") ? base : `${base}.json`);
    if (next.startsWith("../") || seen.has(next) || !existsSync(join(root, next))) continue;
    const inherited = appliedPlugins(
      root,
      next,
      readTsconfig(root, next),
      new Set([...seen, next]),
    );
    if (inherited !== undefined) return inherited;
  }
  return undefined;
};

const gateProblems = (plugins: unknown): ReadonlyArray<string> => {
  const plugin = Array.isArray(plugins)
    ? plugins.find((entry) => field(entry, "name") === PLUGIN)
    : undefined;
  if (plugin === undefined)
    return [`compilerOptions.plugins has no ${PLUGIN}: the Effect diagnostics never reach tsc`];
  const problems: Array<string> = [];
  const errorsIgnored = field(plugin, "ignoreEffectErrorsInTscExitCode") === true;
  const warningsIgnored = field(plugin, "ignoreEffectWarningsInTscExitCode") === true;
  if (errorsIgnored)
    problems.push("ignoreEffectErrorsInTscExitCode is true: tsc exits 0 on Effect errors");
  const severity = field(plugin, "diagnosticSeverity");
  const weak = REQUIRED_BLOCKING.filter((diagnostic) => {
    const level = field(severity, diagnostic);
    return !((level === "error" && !errorsIgnored) || (level === "warning" && !warningsIgnored));
  });
  if (weak.length > 0)
    problems.push(
      `diagnosticSeverity must make ${weak.join(", ")} block tsc ("error", or "warning" with warnings not ignored)`,
    );
  return problems;
};

/**
 * Every tsconfig, the root's first of all, runs the Effect language service with the gate on: `tsc` is where
 * `floatingEffect`, `schemaNumber` and the ambient-global diagnostics fail the build. What is judged is what applies to
 * it, its own settings or those it inherits from a tsconfig of the repository.
 */
export const languageServiceGate: ArchRule = {
  id: "language-service-gate",
  run: (_sources, { root }) => {
    const violation = (path: string, message: string): Violation => ({
      rule: "language-service-gate",
      path,
      line: 0,
      message,
    });
    if (!existsSync(join(root, "tsconfig.json")))
      return [violation("tsconfig.json", "the root tsconfig.json does not exist")];
    const isTsconfig = (path: string): boolean => /(^|\/)tsconfig[^/]*\.json$/.test(path);
    const paths = [
      ...readdirSync(root).filter(isTsconfig),
      ...["apps", "packages", "tools"].flatMap((dir) => listFiles(root, dir, isTsconfig)),
    ];
    return paths.flatMap((path) => {
      let plugins: unknown;
      try {
        plugins = appliedPlugins(root, path, readTsconfig(root, path), new Set([path]));
      } catch (error) {
        return [
          violation(path, `it, or what it extends, is not readable as JSONC: ${String(error)}`),
        ];
      }
      return gateProblems(plugins).map((message) => violation(path, message));
    });
  },
};
