/** Seeds for `typecheck` (tsc and the Effect language service), `lint` (oxlint) and `fmt:check` (oxfmt). */
import type { Seed } from "./seed.ts";

const TYPECHECK = ["bun", "run", "typecheck"];

const language = (diagnostic: string, where: string, file: string, code: string): Seed => ({
  check: `typecheck: Effect language service ${diagnostic} (${where})`,
  files: { [file]: code },
  command: TYPECHECK,
  expect: [file, `effect(${diagnostic})`],
});

export const TSC_SEEDS: ReadonlyArray<Seed> = [
  language(
    "floatingEffect",
    "domain",
    "packages/domain/src/__seeded_floating.ts",
    'import { Effect } from "effect";\nexport const f = (): number => {\n  Effect.log("x");\n  return 1;\n};\n',
  ),
  language(
    "globalDate",
    "domain",
    "packages/domain/src/__seeded_date.ts",
    "export const now = (): number => Date.now();\n",
  ),
  language(
    "globalRandom",
    "application",
    "packages/application/src/__seeded_random.ts",
    "export const roll = (): number => Math.random();\n",
  ),
  language(
    "globalFetch",
    "domain",
    "packages/domain/src/__seeded_fetch.ts",
    'export const get = (): Promise<Response> => fetch("https://example.com");\n',
  ),
  language(
    "processEnv",
    "application",
    "packages/application/src/__seeded_env.ts",
    'export const home = (): string | undefined => process.env["HOME"];\n',
  ),
  language(
    "globalConsole",
    "domain",
    "packages/domain/src/__seeded_console.ts",
    'export const say = (): void => console.log("x");\n',
  ),
  language(
    "nodeBuiltinImport",
    "application",
    "packages/application/src/__seeded_node.ts",
    'import { readFileSync } from "node:fs";\nexport const read = readFileSync;\n',
  ),
  language(
    "schemaNumber",
    "contract",
    "packages/contract/src/__seeded_number.ts",
    'import { Schema } from "effect";\nexport const Size = Schema.Struct({ size: Schema.Number });\n',
  ),
];

export const STYLE_SEEDS: ReadonlyArray<Seed> = [
  {
    check: "lint: oxlint no-debugger (warnings denied)",
    files: {
      "packages/domain/src/__seeded_debugger.ts": "export function f(): void {\n  debugger;\n}\n",
    },
    command: ["bun", "run", "lint"],
    expect: ["__seeded_debugger.ts", "no-debugger"],
  },
  {
    check: "fmt:check: oxfmt",
    files: { "packages/domain/src/__seeded_format.ts": "export   const   x=1\n" },
    command: ["bun", "run", "fmt:check"],
    expect: "__seeded_format.ts",
  },
  {
    check: "check:fsd: steiger (a feature imports another feature)",
    files: {
      "apps/web/src/features/seeded-a/index.ts": 'export { a } from "./model/a.ts";\n',
      "apps/web/src/features/seeded-a/model/a.ts":
        'import { b } from "../../seeded-b/index.ts";\nexport const a = b;\n',
      "apps/web/src/features/seeded-b/index.ts": 'export { b } from "./model/b.ts";\n',
      "apps/web/src/features/seeded-b/model/b.ts": "export const b = 1;\n",
    },
    command: ["bun", "run", "check:fsd"],
    expect: ["seeded-a", "fsd/forbidden-imports"],
  },
];
