/**
 * One seed for every rule of `tools/arch-check` (`bun run check:arch --no-depcruise`), the re-implemented Effect rules
 * included. The routes rule reads a generated document, so its seeds run on scratch trees.
 */
import type { Seed } from "./seed.ts";

const RULES = ["bun", "run", "check:arch", "--no-depcruise"];
const SCRATCH = ["bun", "{repo}/tools/arch-check/main.ts", "--root", "{root}", "--no-depcruise"];

const seed = (rule: string, files: Record<string, string>): Seed => ({
  check: `check:arch: ${rule}`,
  files,
  command: RULES,
  // the finding names the seeded file, so a violation already in the tree cannot stand in for the seed
  expect: `${rule}: ${Object.keys(files)[0] ?? ""}`,
});

const operations = (rows: ReadonlyArray<Record<string, string>>): Seed["files"] => ({
  "docs/api/operations.json": `${JSON.stringify(rows, null, 2)}\n`,
  "packages/domain/src/a.ts": "export const a = 1;\n",
});

const routes = (what: string, rows: ReadonlyArray<Record<string, string>>): Seed => ({
  check: `check:arch: routes-follow-url-rules (${what})`,
  tree: "scratch",
  copy: ["tsconfig.json", "tsconfig.base.json"],
  files: operations(rows),
  command: SCRATCH,
  expect: "routes-follow-url-rules: docs/api/operations.json",
});

const PALETTE_STUB = ":root {\n  --white: oklch(1 0 0);\n}\n";

const tokenSeed = (
  rule: string,
  what: string,
  tokens: string,
  palette: string = PALETTE_STUB,
): Seed => ({
  check: `check:arch: ${rule} (${what})`,
  tree: "scratch",
  copy: ["tsconfig.json", "tsconfig.base.json"],
  files: {
    "packages/domain/src/a.ts": "export const a = 1;\n",
    "apps/web/src/app/styles/palette.css": palette,
    "apps/web/src/app/styles/tokens.css": tokens,
    "apps/web/src/app/styles/product.css":
      ":root {\n  --pen: oklch(0.32 0.05 50);\n}\n.dark {\n  --pen: oklch(0.88 0.04 70);\n}\n",
  },
  command: SCRATCH,
  expect: `${rule}: apps/web/src/app/styles/${palette === PALETTE_STUB ? "tokens" : "palette"}.css`,
});

const longFile = (): string =>
  Array.from({ length: 601 }, (_, index) => `export const x${index} = ${index};\n`).join("");

const longComponent = (): string =>
  `export const Big = () => (\n  <ul>\n${Array.from({ length: 397 }, () => "    <li>x</li>\n").join("")}  </ul>\n);\n`;

export const ARCH_SEEDS: ReadonlyArray<Seed> = [
  seed("no-vivid-css-import", {
    "apps/web/src/app/styles/__seeded_vivid.css":
      '@import\n  url("@journeykit/vivid-ui/vivid.css");\n',
  }),
  seed("no-vivid-css-import", {
    "apps/web/src/app/styles/__seeded_vivid_alias.css": '@import "@vivid/ui/vivid.css";\n',
  }),
  seed("date-colour-roles", {
    "apps/web/src/pages/seeded/ui/holiday.tsx":
      'export const icon = () => <span className="text-holiday" />;\n',
  }),
  seed("row-colour-roles", {
    "apps/web/src/entities/plan-item/ui/__seeded_colour.tsx":
      'export const row = () => <span className="text-destructive" />;\n',
  }),
  seed("error-colour-roles", {
    "apps/web/src/pages/seeded/ui/error.tsx":
      'export const label = () => <p className="text-destructive" />;\n',
  }),
  seed("filled-destructive", {
    "apps/web/src/pages/seeded/ui/confirm.tsx":
      'export const action = () => <button variant="destructive" />;\n',
  }),
  seed("no-ambient-time", {
    "packages/domain/src/__seeded_time.ts": "export const now = (): number => Date.now();\n",
  }),
  seed("no-effect-promise", {
    "packages/adapters/src/blobs-r2/__seeded_promise.ts":
      'import { Effect } from "effect";\nexport const one = Effect.promise(() => Promise.resolve(1));\n',
  }),
  seed("no-sync-fs-outside-try", {
    "packages/adapters/src/blobs-r2/__seeded_sync_fs.ts":
      'import { readFileSync } from "node:fs";\nexport const read = (path: string): string => readFileSync(path, "utf8");\n',
  }),
  seed("no-json-parse", {
    "packages/domain/src/__seeded_json.ts":
      "export const read = (text: string): unknown => JSON.parse(text);\n",
  }),
  seed("effect-fn-port-methods", {
    "packages/adapters/src/blobs-r2/__seeded_port.ts":
      'import { Effect } from "effect";\nconst Storage = { of: <A>(value: A): A => value };\nexport const StorageSeeded = Storage.of({ read: (key: string) => Effect.succeed(key) });\n',
  }),
  seed("no-unchecked-casts", {
    "packages/domain/src/__seeded_cast.ts":
      "export const count = (value: string): number => value as unknown as number;\n",
  }),
  seed("tagged-error-tags", {
    "packages/domain/src/__seeded_tag.ts":
      'import { Schema } from "effect";\nexport class SeededMissing extends Schema.TaggedError<SeededMissing>()("SeededGone", {}) {}\n',
  }),
  seed("effect-run-only-at-entry", {
    "packages/domain/src/__seeded_run.ts":
      'import { Effect } from "effect";\nexport const value = Effect.runPromise(Effect.succeed(1));\n',
  }),
  seed("env-only-at-entry", {
    "packages/domain/src/__seeded_env.ts":
      'export const home = (): string | undefined => process.env["HOME"];\n',
  }),
  seed("max-file-lines", { "packages/domain/src/__seeded_long.ts": longFile() }),
  seed("no-silent-swallow", {
    "packages/domain/src/__seeded_swallow.ts":
      'import { Effect } from "effect";\nexport const maybe = (effect: Effect.Effect<number, Error>) => Effect.option(effect);\n',
  }),
  seed("language-service-gate", {
    "tsconfig.seeded-weak.json":
      '{ "compilerOptions": { "plugins": [{ "name": "@effect/language-service", "ignoreEffectErrorsInTscExitCode": true }] } }\n',
  }),
  seed("plugin-owns-its-names", {
    "packages/contract/src/__seeded_b/ports.ts":
      'import { definePort } from "@nabom/kernel";\nexport const Other = definePort("__seeded_b/Other", { version: 1, stability: "alpha", suite: "x", collections: { seededThings: {} } });\n',
    "packages/contract/src/__seeded_a/ports.ts":
      'import { definePort } from "@nabom/kernel";\nexport const Seeded = definePort("__seeded_a/Seeded", { version: 1, stability: "alpha", suite: "x", collections: { seededThings: {} } });\n',
  }),
  seed("plugin-owns-its-names", {
    "packages/domain/src/__seeded_c/events.ts":
      'import { EventEnvelope } from "@nabom/kernel";\nexport const Happened = EventEnvelope("other/Happened", {});\n',
  }),
  seed("no-raw-korean", {
    "apps/web/src/features/seeded/ui/__seeded_korean.tsx":
      "export const Note = () => <p>새 문구</p>;\n",
  }),
  seed("copy-denylist", {
    "apps/web/messages/ko/__seeded.json": '{ "seeded_note": "일정이 연체되었어요" }\n',
  }),
  seed("shared-ui-used", {
    "apps/web/src/shared/ui/seeded/index.ts": 'export { SeededPart } from "./__seeded_part.tsx";\n',
    "apps/web/src/shared/ui/seeded/__seeded_part.tsx": "export const SeededPart = () => null;\n",
  }),
  seed("max-component-size", {
    "apps/web/src/features/seeded/ui/__seeded_big.tsx": longComponent(),
  }),
  seed("interaction-via-shared-ui", {
    "apps/web/src/pages/seeded/ui/__seeded_button.tsx":
      'export const Press = () => <button type="button">x</button>;\n',
  }),
  {
    ...seed("interaction-via-shared-ui", {
      "apps/web/src/pages/seeded/ui/__seeded_click.tsx":
        "export const Press = () => <div onClick={() => undefined}>x</div>;\n",
    }),
    check: "check:arch: interaction-via-shared-ui (onClick on a DOM element)",
  },
  seed("reduced-motion-followed", {
    "apps/web/src/features/seeded/ui/__seeded_motion.ts":
      'import { useReducedMotion } from "motion/react";\nexport const reduced = useReducedMotion;\n',
  }),
  tokenSeed(
    "token-parity",
    "a name in :root and not in .dark",
    ":root {\n  --background: oklch(0.98 0.005 78);\n  --ring: oklch(0.5 0.1 140);\n}\n.dark {\n  --background: oklch(0.2 0.01 60);\n}\n",
  ),
  tokenSeed(
    "token-contrast",
    "text under 4.5:1",
    ":root {\n  --background: oklch(0.98 0.005 78);\n  --foreground: oklch(0.9 0.005 78);\n}\n.dark {\n  --background: oklch(0.2 0.01 60);\n  --foreground: oklch(0.9 0.005 78);\n}\n",
  ),
  {
    check: "check:arch: no-raw-color (a hex value in a component)",
    tree: "scratch",
    copy: ["tsconfig.json", "tsconfig.base.json"],
    files: {
      "apps/web/src/pages/seeded/ui/__seeded_color.tsx":
        'export const Dot = () => <i style={{ color: "#ff0000" }} />;\n',
    },
    command: SCRATCH,
    expect: "no-raw-color: apps/web/src/pages/seeded/ui/__seeded_color.tsx",
  },
  tokenSeed(
    "token-scale",
    "a palette colour with steps missing",
    ":root {\n  --background: oklch(0.98 0.005 78);\n}\n.dark {\n  --background: oklch(0.2 0.01 60);\n}\n",
    ":root {\n  --white: oklch(1 0 0);\n  --green-500: oklch(0.64 0.17 141);\n}\n",
  ),
  seed("no-primitive-color", {
    "apps/web/src/pages/seeded/ui/__seeded_primitive.tsx":
      'export const Dot = () => <i className="bg-green-500" />;\n',
  }),
  {
    ...seed("no-primitive-color", {
      "apps/web/src/pages/seeded/ui/__seeded_white.tsx":
        'export const Disc = () => <i className="bg-white" />;\n',
    }),
    check: "check:arch: no-primitive-color (Tailwind's white, which the theme does not generate)",
  },
  seed("radius-roles", {
    "apps/web/src/pages/seeded/ui/__seeded_radius.tsx":
      'export const Card = () => <div className="rounded-md" />;\n',
  }),
  routes("a colon in the path", [{ name: "items.list", method: "GET", path: "/v1/items:list" }]),
  routes("a write that is a GET", [
    { name: "items.create", method: "GET", path: "/v1/items", effect: "write" },
  ]),
  routes("a singular collection", [{ name: "item.list", method: "GET", path: "/v1/item" }]),
  {
    check: "check:arch: routes-follow-url-rules (the generated list is missing)",
    tree: "scratch",
    copy: ["tsconfig.json", "tsconfig.base.json"],
    files: { "packages/domain/src/a.ts": "export const a = 1;\n" },
    command: SCRATCH,
    expect: "routes-follow-url-rules: docs/api/operations.json",
  },
  {
    check: "check:arch: could not run on a tree with no TypeScript (exit 2, never a pass)",
    tree: "scratch",
    files: { "packages/domain/README.txt": "nothing to analyse\n" },
    command: SCRATCH,
    expect: "could not run",
  },
];
