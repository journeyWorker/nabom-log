/**
 * Layer and dependency rules of the nabom-log workspace (docs/architecture/architecture.md 3.3,
 * docs/agents/architecture-backend.md 1). Imports go inward:
 *
 *   kernel <- domain <- contract <- application <- adapters <- apps/api (app-layer*.ts) ; web and cli: contract + domain
 *
 * Run through `bun run check:arch`: tools/arch-check/main.ts feeds this file to dependency-cruiser and fails on a
 * cruise that analysed no TypeScript, so a rule never passes because nothing was read. dependency-cruiser 18.8+
 * reads TypeScript 7.1 natively; there is no second TypeScript for it.
 */
const { existsSync } = require("node:fs");

// A package by what depcruise reports: the resolved path inside node_modules, or, when the package is not installed
// where the importer looks (a workspace dependency of another package, a scratch tree), the bare specifier. A rule
// about a package must hold in both cases.
const npm = (pkg) => `((^|/)node_modules/(${pkg})/|^(${pkg})(/|$))`;

// effect 4 ships its stable modules as top-level files of dist/ (`dist/Schema.js`, `dist/Effect.js`, `dist/index.js`,
// imported as `effect/Schema`, `effect`); everything below a directory of dist/ is a separate entry point for a
// runtime, a transport or an engine.
const ENGINES =
  "ai|chat|cli|cluster|crypto|devtools|eventlog|graphql|http|http-api|jose|net|observability|persistence|process|protobuf|reactivity|rpc|socket|sql|testing|workers|workflow";
const EFFECT = npm("effect");
const EFFECT_STABLE =
  "((^|/)node_modules/effect/dist/([A-Z][A-Za-z0-9]*|index)\\.js$|^effect$|^effect/[A-Z][A-Za-z0-9]*$)";
const effectEngine = (engines) =>
  `((^|/)node_modules/effect/dist/(${engines})/|^effect/(${engines})(/|$))`;

// `src/` of a package or an app: what ships.
const SRC = "^(packages/[a-z0-9-]+|apps/[a-z0-9-]+)/src/";
// Workspace imports are checked by layerRules; the package allowlists below apply to externals.
const WORKSPACE = "^(packages|apps)/|^@nabom/";
// Only the Worker entry and composition root may know the platform.
const ENTRY = "^apps/api/src/(main|main-qa|worker|app-layer|app-layer-[a-z0-9-]+)\\.ts$";

const layerRulesJson = process.env.NABOM_LAYER_RULES;
if (!layerRulesJson) throw new Error("Run dependency-cruiser through bun run check:arch");
const layerRules = JSON.parse(layerRulesJson);

module.exports = {
  forbidden: [
    ...layerRules,
    {
      name: "kernel-only-stable-effect",
      comment:
        "Outside the workspace, kernel uses only the stable modules of effect (the top-level files of dist/), never an engine or Node built-in.",
      severity: "error",
      from: { path: "^packages/kernel/src/" },
      to: { pathNot: `(${WORKSPACE}|${EFFECT_STABLE})` },
    },
    {
      name: "domain-only-effect",
      comment:
        "Outside the workspace, domain uses Effect, the date libraries, and the repeat-rule library with its Temporal shim.",
      severity: "error",
      from: { path: "^packages/domain/src/" },
      to: {
        pathNot: `(${WORKSPACE}|${EFFECT}|${npm("date-fns")}|${npm("@date-fns/tz")}|${npm("rrule-temporal")}|${npm("temporal-polyfill")})`,
      },
    },
    {
      name: "domain-no-effect-runtime-modules",
      comment:
        "domain uses effect's data and Schema modules only; http, sql, cli, rpc, ai, process and the other engines belong to the outer layers.",
      severity: "error",
      from: { path: "^packages/domain/src/" },
      to: { path: effectEngine(ENGINES) },
    },
    {
      name: "contract-external-dependencies",
      comment: "Outside the workspace, contract uses only Effect.",
      severity: "error",
      from: { path: "^packages/contract/src/" },
      to: {
        pathNot: `(${WORKSPACE}|${EFFECT})`,
      },
    },
    {
      name: "atip-validate-in-tests-only",
      comment: "@monotide/atip/validate is for test suites; no shipped source imports it.",
      severity: "error",
      from: { path: SRC },
      to: {
        path: `((^|/)node_modules/@monotide/atip/dist/validate\\.|^@monotide/atip/validate)`,
      },
    },
    {
      name: "src-imports-no-tests",
      comment:
        "shipped source never imports test code (fakes, seeds, harnesses) or the repo's tools.",
      severity: "error",
      from: { path: SRC },
      to: { path: "^(packages|apps)/[a-z0-9-]+/(test|e2e)/|^tools/" },
    },
    {
      name: "application-no-platform",
      comment: "Use cases do not import platform packages or bun:/cloudflare: modules.",
      severity: "error",
      from: { path: "^packages/application/src/" },
      to: {
        path: `(${npm("@effect/platform-[a-z0-9-]+|@types/bun")}|^(bun|cloudflare):)`,
      },
    },
    {
      name: "application-no-builtins",
      comment:
        "use cases reach the outside through ports: no node built-ins. depcruise resolves `node:fs` to the core module `fs` (its path never starts with `node:`), so this rule matches the dependency type.",
      severity: "error",
      from: { path: "^packages/application/src/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "adapters-do-not-import-each-other",
      comment:
        "an adapter module is one folder of packages/adapters/src; shared helpers go to packages/adapters/src/shared.",
      severity: "error",
      from: { path: "^packages/adapters/src/([^/]+)/" },
      to: {
        path: "^packages/adapters/src/([^/]+)/",
        pathNot: "^packages/adapters/src/($1|shared)/",
      },
    },
    {
      name: "modules-meet-through-ports",
      comment:
        "a domain module never imports another module's folder; modules meet through published ports (docs/architecture/architecture.md 3.3). Files directly under packages/domain/src (index, shared helpers) are not a module.",
      severity: "error",
      from: { path: "^packages/domain/src/([^/]+)/" },
      to: {
        path: "^packages/domain/src/([^/]+)/",
        pathNot: "^packages/domain/src/($1)/",
      },
    },
    {
      name: "module-code-imports-no-sql-client",
      comment:
        "use cases and module code never import a SQL client or ORM; they use their port, whose adapter owns the SQL.",
      severity: "error",
      from: { path: "^packages/application/src/" },
      to: {
        path: `(${npm("drizzle-orm|drizzle-kit|@effect/sql[a-z0-9-]*|better-sqlite3|pg|postgres")}|${effectEngine("sql")})`,
      },
    },
    {
      name: "only-edges-import-transport",
      comment:
        "effect's HTTP module is the edges' transport: only apps/api/src/edge-* and the CLI's HTTP boundary (apps/cli/src/client.ts, apps/cli/src/main.ts) import it.",
      severity: "error",
      from: {
        path: "^(packages|apps)/",
        pathNot: "^(apps/api/src/edge-[a-z0-9-]+(/|\\.ts$)|apps/cli/src/(client|main)\\.ts$)",
      },
      to: { path: effectEngine("http") },
    },
    {
      name: "only-edges-import-transport",
      comment:
        "effect's HTTP API and AI (MCP) modules are the server edges' transport: only apps/api/src/edge-* imports them.",
      severity: "error",
      from: { path: "^(packages|apps)/", pathNot: "^apps/api/src/edge-[a-z0-9-]+(/|\\.ts$)" },
      to: { path: effectEngine("http-api|ai") },
    },
    {
      name: "drizzle-only-in-sql",
      comment:
        "drizzle-orm belongs to the SQL adapter and to better-auth's adapter (its tables): packages/adapters/src/sql-d1 and packages/adapters/src/account-better-auth.",
      severity: "error",
      from: { path: SRC, pathNot: "^packages/adapters/src/(sql-d1|account-better-auth)/" },
      to: { path: npm("drizzle-orm") },
    },
    {
      name: "better-auth-only-in-auth",
      comment:
        "better-auth and its packages belong to packages/adapters/src/account-better-auth (server) and apps/web/src/shared/auth (client).",
      severity: "error",
      from: {
        path: SRC,
        pathNot: "^(packages/adapters/src/account-better-auth|apps/web/src/shared/auth)/",
      },
      to: { path: npm("better-auth|@better-auth/[a-z0-9-]+") },
    },
    {
      name: "dexie-only-in-storage",
      comment:
        "dexie is the device store: apps/web/src/shared/outbox (the command outbox) and apps/web/src/shared/api (the query cache persister).",
      severity: "error",
      from: { path: SRC, pathNot: "^apps/web/src/shared/(outbox|api)/" },
      to: { path: npm("dexie|dexie-react-hooks") },
    },
    {
      name: "headless-base",
      comment:
        "Radix stays inside shared/ui (D92). App and package source do not import React Aria or its date helpers; these may be installed as peers of the vivid CLI.",
      severity: "error",
      from: { path: SRC },
      to: {
        path: npm(
          "react-aria[a-z0-9-]*|react-stately|@react-aria/[a-z0-9-]+|@react-stately/[a-z0-9-]+|@react-types/[a-z0-9-]+|@internationalized/[a-z0-9-]+",
        ),
      },
    },
    {
      name: "vivid-cli-only",
      comment: "The public vivid package is installed for root CLI tooling only.",
      severity: "error",
      from: { path: "^(packages|apps)/" },
      to: { path: npm("@vivid/ui|@journeykit/vivid-ui") },
    },
    {
      name: "headless-base",
      comment:
        "Radix (`radix-ui`, `@radix-ui/*`) belongs to apps/web/src/shared/ui. The app uses DayCalendar instead of react-day-picker.",
      severity: "error",
      from: { path: SRC, pathNot: "^apps/web/src/shared/ui/" },
      to: { path: npm("radix-ui|@radix-ui/[a-z0-9-]+") },
    },
    {
      name: "headless-base",
      severity: "error",
      from: { path: "^apps/web/src/" },
      to: { path: npm("react-day-picker|react-wheel-picker") },
    },
    {
      name: "headless-base",
      comment:
        "Base UI (`@base-ui/react`) is gone (D92): the shared components are Avara items on Radix, and no file imports it again.",
      severity: "error",
      from: { path: SRC },
      to: { path: npm("@base-ui/react") },
    },
    {
      name: "one-animation-library",
      comment:
        "`motion` is the web's one animation library (D97): `gsap` is imported by no file, so an Avara item that has only a GSAP build is not installed.",
      severity: "error",
      from: { path: "^(packages|apps)/" },
      to: { path: npm("gsap|@gsap/[a-z0-9-]+") },
    },
    {
      name: "one-class-merge",
      comment:
        "classes are merged by apps/web/src/shared/lib/classes/cn.ts, the `cn` package configured with the scales of tokens.css (shadow-raised, rounded-control, text-caption, ...); the package itself, which knows Tailwind's own steps only, is imported there and nowhere else (components.json `aliases.utils` points shadcn there too).",
      severity: "error",
      from: { path: "^apps/web/", pathNot: "^apps/web/src/shared/lib/classes/cn\\.ts$" },
      to: { path: npm("cn") },
    },
    {
      name: "qa-only-at-qa-entry",
      comment:
        "dev-only QA run enrollment, sign-in, registry and request clock are reachable only through the dev Worker entry and the web login build switch.",
      severity: "error",
      from: {
        path: "^(packages|apps)/",
        pathNot: [
          "^apps/api/src/(main-qa|app-layer-qa)\\.ts$",
          "^packages/adapters/src/account-better-auth/qa(-runs)?\\.ts$",
          "^apps/web/src/pages/login/ui/(qa-login|login-page)\\.tsx$",
        ],
      },
      to: {
        path: [
          "^apps/api/src/(main-qa|app-layer-qa)\\.ts$",
          "^packages/adapters/src/account-better-auth/qa(-runs)?\\.ts$",
          "^packages/adapters/migrations-qa/",
          "^apps/web/src/pages/login/ui/qa-login\\.tsx$",
        ],
      },
    },
    {
      name: "cloudflare-only-at-entry",
      comment:
        "`cloudflare:*` modules (the Worker runtime) are imported by the Worker entry (apps/api/src/main.ts) and the composition root only.",
      severity: "error",
      from: { path: "^(packages|apps)/", pathNot: ENTRY },
      to: { path: "^cloudflare:" },
    },
    {
      name: "no-unresolvable",
      comment:
        "an import depcruise cannot resolve is invisible to every other rule. `cloudflare:*` is the Worker runtime's own scheme (cloudflare-only-at-entry owns it); anything else that does not resolve fails.",
      severity: "error",
      from: { path: "^(packages|apps)/" },
      to: { couldNotResolve: true, pathNot: "^cloudflare:" },
    },
    {
      name: "no-circular",
      comment: "a cycle makes the layers meaningless: break it with a port or a lower module.",
      severity: "error",
      from: { path: "^(packages|apps)/" },
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Fixtures are data; build outputs are not source.
    exclude: {
      path: "(^|/)(test|e2e)/fixtures/|^(packages|apps)/[a-z0-9-]+/(dist|dist-qa|\\.cloudflare)/",
    },
    tsPreCompilationDeps: true,
    // Scratch trees of the tests have no tsconfig: the repo resolves through tsconfig.depcruise.json (the root one plus
    // apps/web's `~/` alias, so web imports through `~/…` resolve and no-circular and the layer rules see them).
    ...(existsSync("tsconfig.depcruise.json")
      ? { tsConfig: { fileName: "tsconfig.depcruise.json" } }
      : {}),
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
  },
};
