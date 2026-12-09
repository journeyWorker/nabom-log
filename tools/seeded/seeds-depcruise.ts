/**
 * One seed for every rule of `.dependency-cruiser.cjs`, run through `bun run check:arch`. A seed that imports another
 * file of the repo brings that file along, so it holds in any state of the tree.
 */
import type { Seed } from "./seed.ts";

const ARCH = ["bun", "run", "check:arch"];

const seed = (rule: string, files: Record<string, string>, what?: string): Seed => ({
  check: `check:arch: dependency-cruiser ${rule}${what === undefined ? "" : ` (${what})`}`,
  files,
  command: ARCH,
  // the first file is the importer: the finding names it, so a violation already in the tree cannot stand in for the seed
  expect: `${rule}: ${Object.keys(files)[0] ?? ""}`,
});

const NODE_FS = 'import { readFileSync } from "node:fs";\nexport const read = readFileSync;\n';
const TARGET = "export const target = 1;\n";
const use = (path: string): string =>
  `import { target } from "${path}";\nexport const used = target;\n`;

export const DEPCRUISE_SEEDS: ReadonlyArray<Seed> = [
  seed("kernel-only-stable-effect", {
    "packages/kernel/src/__seeded_engine.ts":
      'import { HttpClient } from "effect/http";\nexport const client = HttpClient;\n',
  }),
  seed("domain-only-effect", { "packages/domain/src/__seeded_node.ts": NODE_FS }),
  seed("domain-no-effect-runtime-modules", {
    "packages/domain/src/__seeded_sql.ts":
      'import { SqlClient } from "effect/sql";\nexport const client = SqlClient;\n',
  }),
  seed("layer-imports-contract", {
    "packages/contract/src/__seeded_inward.ts": use("../../application/src/__seeded_target.ts"),
    "packages/application/src/__seeded_target.ts": TARGET,
  }),
  seed("atip-validate-in-tests-only", {
    "packages/contract/src/__seeded_validate.ts":
      'import { envelopeProblems } from "@journeykit/atip/validate";\nexport const check = envelopeProblems;\n',
  }),
  seed("src-imports-no-tests", {
    "apps/api/src/__seeded_test_import.ts": use("../test/__seeded_fixture.ts"),
    "apps/api/test/__seeded_fixture.ts": TARGET,
  }),
  seed("layer-imports-application", {
    "packages/application/src/__seeded_adapter.ts": use("../../adapters/src/__seeded_target.ts"),
    "packages/adapters/src/__seeded_target.ts": TARGET,
  }),
  seed("application-no-builtins", { "packages/application/src/__seeded_builtin.ts": NODE_FS }),
  seed("adapters-do-not-import-each-other", {
    "packages/adapters/src/__seeded_a/index.ts": use("../__seeded_b/index.ts"),
    "packages/adapters/src/__seeded_b/index.ts": TARGET,
  }),
  seed("layer-imports-adapters", {
    "packages/adapters/src/__seeded_a/index.ts": use("../../../../apps/api/src/__seeded_target.ts"),
    "apps/api/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-api", {
    "apps/api/src/edge-http/__seeded_adapter.ts": use(
      "../../../../packages/adapters/src/__seeded_a/index.ts",
    ),
    "packages/adapters/src/__seeded_a/index.ts": TARGET,
  }),
  seed("layer-imports-web", {
    "apps/web/src/shared/lib/__seeded_import.ts": use(
      "../../../../../packages/application/src/__seeded_target.ts",
    ),
    "packages/application/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-cli", {
    "apps/cli/src/__seeded_import.ts": use("../../../packages/adapters/src/__seeded_target.ts"),
    "packages/adapters/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-cli", {
    "apps/cli/src/__seeded_peer.ts": use("../../api/src/__seeded_target.ts"),
    "apps/api/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-kernel", {
    "packages/kernel/src/__seeded_domain.ts": use("../../domain/src/__seeded_target.ts"),
    "packages/domain/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-domain", {
    "packages/domain/src/__seeded_contract.ts": use("../../contract/src/__seeded_target.ts"),
    "packages/contract/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-api-composition", {
    "apps/api/src/app-layer-seeded.ts": use("../../web/src/__seeded_target.ts"),
    "apps/web/src/__seeded_target.ts": TARGET,
  }),
  seed("layer-imports-track", {
    "apps/track/src/__seeded_cli.ts": use("../../cli/src/__seeded_target.ts"),
    "apps/cli/src/__seeded_target.ts": TARGET,
  }),
  seed("contract-external-dependencies", {
    "packages/contract/src/__seeded_node.ts": NODE_FS,
  }),
  seed("application-no-platform", {
    "packages/application/src/__seeded_platform.ts":
      'import { Database } from "bun:sqlite";\nexport const Sqlite = Database;\n',
  }),
  seed("modules-meet-through-ports", {
    "packages/domain/src/__seeded_a/index.ts": use("../__seeded_b/index.ts"),
    "packages/domain/src/__seeded_b/index.ts": TARGET,
  }),
  seed("module-code-imports-no-sql-client", {
    "packages/application/src/__seeded_sql.ts":
      'import { drizzle } from "drizzle-orm/d1";\nexport const orm = drizzle;\n',
  }),
  seed("only-edges-import-transport", {
    "packages/application/src/__seeded_http.ts":
      'import { HttpClient } from "effect/http";\nexport const client = HttpClient;\n',
  }),
  seed("drizzle-only-in-sql", {
    "packages/adapters/src/blobs-r2/__seeded_orm.ts":
      'import { sql } from "drizzle-orm";\nexport const raw = sql;\n',
  }),
  seed("better-auth-only-in-auth", {
    "apps/api/src/edge-http/__seeded_auth.ts":
      'import { betterAuth } from "better-auth";\nexport const auth = betterAuth;\n',
  }),
  seed("dexie-only-in-storage", {
    "apps/web/src/features/__seeded_store.ts":
      'import Dexie from "dexie";\nexport const store = Dexie;\n',
  }),
  seed(
    "headless-base",
    {
      "apps/web/src/shared/ui/__seeded_aria.ts":
        'import { Button } from "react-aria-components";\nexport const button = Button;\n',
    },
    "React Aria, even in shared/ui",
  ),
  seed(
    "headless-base",
    {
      "apps/web/src/shared/ui/__seeded_dates.ts":
        'import { parseDate } from "@internationalized/date";\nexport const parse = parseDate;\n',
    },
    "@internationalized, even in shared/ui",
  ),
  seed(
    "headless-base",
    {
      "apps/web/src/features/__seeded_drawer.ts":
        'import { Drawer } from "@base-ui/react/drawer";\nexport const drawer = Drawer;\n',
    },
    "Base UI in a screen",
  ),
  seed(
    "headless-base",
    {
      "apps/web/src/shared/ui/__seeded_base.ts":
        'import { Drawer } from "@base-ui/react/drawer";\nexport const drawer = Drawer;\n',
    },
    "Base UI in shared/ui",
  ),
  seed(
    "headless-base",
    {
      "apps/web/src/pages/__seeded_radix.ts":
        'import { Dialog } from "radix-ui";\nexport const dialog = Dialog;\n',
    },
    "Radix in a screen",
  ),
  seed(
    "headless-base",
    {
      "apps/web/src/pages/__seeded_picker.ts":
        'import { DayPicker } from "react-day-picker";\nexport const picker = DayPicker;\n',
    },
    "react-day-picker in a screen",
  ),
  seed(
    "vivid-cli-only",
    {
      // This subpath does not resolve through the public package; depcruise keeps the alias specifier.
      "apps/web/src/shared/ui/__seeded_vivid.ts": 'import "@vivid/ui/cli-only-seed";\n',
    },
    "unresolved alias specifier",
  ),
  seed(
    "vivid-cli-only",
    {
      "apps/api/src/__seeded_vivid.ts":
        'import { Button } from "@journeykit/vivid-ui";\nexport const button = Button;\n',
    },
    "public package in the Worker",
  ),
  seed("one-animation-library", {
    "apps/web/src/shared/ui/__seeded_gsap.ts":
      'import { gsap } from "gsap";\nexport const tween = gsap;\n',
  }),
  seed("one-class-merge", {
    "apps/web/src/shared/ui/__seeded_cn.ts": 'import { cn } from "cn";\nexport const merge = cn;\n',
  }),
  seed("qa-only-at-qa-entry", {
    "apps/api/src/edge-http/__seeded_qa.ts": use("../app-layer-qa.ts"),
  }),
  seed("cloudflare-only-at-entry", {
    "apps/api/src/edge-http/__seeded_runtime.ts":
      'import { env } from "cloudflare:workers";\nexport const bindings = env;\n',
  }),
  seed("no-unresolvable", {
    "packages/domain/src/__seeded_missing.ts": use("./__seeded_nowhere.ts"),
  }),
  seed("no-circular", {
    "packages/domain/src/__seeded_a.ts":
      'import { b } from "./__seeded_b.ts";\nexport const a = (): number => b() + 1;\n',
    "packages/domain/src/__seeded_b.ts":
      'import { a } from "./__seeded_a.ts";\nexport const b = (): number => a() + 1;\n',
  }),
];
