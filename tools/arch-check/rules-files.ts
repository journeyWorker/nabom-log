/**
 * Rules about files as a whole: how long a hand-written source file may be, and that tsc cannot be talked out of the
 * Effect language service's verdicts.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { field, isRecord, parseJsonc } from "../lib/jsonc.ts";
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

const gateProblems = (tsconfig: unknown): ReadonlyArray<string> => {
  const plugins = field(field(tsconfig, "compilerOptions"), "plugins");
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

const hasOwnPlugin = (tsconfig: unknown): boolean => {
  const plugins = field(field(tsconfig, "compilerOptions"), "plugins");
  return Array.isArray(plugins) && plugins.some((entry) => field(entry, "name") === PLUGIN);
};

/**
 * The root `tsconfig.json` carries the Effect language service with the gate on: `tsc` is where `floatingEffect`,
 * `schemaNumber` and the ambient-global diagnostics fail the build. Any other tsconfig that configures the plugin
 * itself is held to the same gate; one that only extends another inherits it.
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
      let parsed: unknown;
      try {
        parsed = parseJsonc(readFileSync(join(root, path), "utf8"));
      } catch (error) {
        return [violation(path, `not readable as JSONC: ${String(error)}`)];
      }
      if (path !== "tsconfig.json" && !hasOwnPlugin(parsed)) {
        const extended = isRecord(parsed) && typeof parsed["extends"] === "string";
        return extended
          ? []
          : [
              violation(
                path,
                `compilerOptions.plugins has no ${PLUGIN}: the Effect diagnostics never reach tsc`,
              ),
            ];
      }
      return gateProblems(parsed).map((message) => violation(path, message));
    });
  },
};
