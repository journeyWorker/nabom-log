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
// The composition root of an app, and, with the Worker entry, the only files that may know the platform.
const APP_LAYER = "^apps/api/src/(app-layer|app-layer-[a-z0-9-]+)\\.ts$";
const ENTRY = "^apps/api/src/(main|main-qa|worker|app-layer|app-layer-[a-z0-9-]+)\\.ts$";

module.exports = {
  forbidden: [
    {
      name: "kernel-only-stable-effect",
      comment:
        "kernel is the shared contract of every plugin: it imports itself and the stable modules of effect (the top-level files of its dist/), never an engine (effect/http, sql, cli, rpc, ai, process, ...) and never a node: module.",
      severity: "error",
      from: { path: "^packages/kernel/src/" },
      to: { pathNot: `(^packages/kernel/src/|${EFFECT_STABLE})` },
    },
    {
      name: "domain-only-effect",
      comment:
        "domain is pure policy and data: it imports kernel, itself, effect, the date library (date-fns, @date-fns/tz) and the repeat-rule library with the Temporal it needs (rrule-temporal, temporal-polyfill: schedule/recurrence.ts is the one door to them), and nothing else (no platform, no node:, no other layer).",
      severity: "error",
      from: { path: "^packages/domain/src/" },
      to: {
        pathNot: `(^packages/(domain|kernel)/src/|${EFFECT}|${npm("date-fns")}|${npm("@date-fns/tz")}|${npm("rrule-temporal")}|${npm("temporal-polyfill")})`,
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
      name: "contract-reads-only-domain",
      comment:
        "contract holds the published ports' specs and the wire schemas: kernel, domain, effect and @journeykit/atip only.",
      severity: "error",
      from: { path: "^packages/contract/src/" },
      to: {
        pathNot: `(^packages/(contract|domain|kernel)/src/|${EFFECT}|${npm("@journeykit/atip")})`,
      },
    },
    {
      name: "atip-validate-in-tests-only",
      comment: "@journeykit/atip/validate loads ajv for test suites; no shipped source imports it.",
      severity: "error",
      from: { path: SRC },
      to: {
        path: `((^|/)node_modules/@journeykit/atip/dist/validate\\.|^@journeykit/atip/validate)`,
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
      name: "application-uses-ports-only",
      comment:
        "use cases reach the outside through ports: no adapters, no apps, no platform packages, no bun: or cloudflare: modules.",
      severity: "error",
      from: { path: "^packages/application/src/" },
      to: {
        path: `(^packages/adapters/|^apps/|${npm("@effect/platform-[a-z0-9-]+|@types/bun")}|^(bun|cloudflare):)`,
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
      name: "adapters-do-not-import-apps",
      comment: "imports go inward: an adapter never reaches into an app.",
      severity: "error",
      from: { path: "^packages/adapters/src/" },
      to: { path: "^apps/" },
    },
    {
      name: "only-composition-root-imports-adapters",
      comment:
        "apps/api wires adapters in src/app-layer.ts and src/app-layer-<part>.ts only; edges, commands and the web use ports, use cases and the contract.",
      severity: "error",
      from: { path: "^apps/[a-z0-9-]+/src/", pathNot: APP_LAYER },
      to: { path: "^packages/adapters/" },
    },
    {
      name: "web-talks-http-only",
      comment:
        "apps/web reaches nabom over HTTP through the contract (and domain's pure functions): never kernel, application, adapters or another app.",
      severity: "error",
      from: { path: "^apps/web/" },
      to: { path: "^packages/(kernel|application|adapters)/|^apps/(api|cli)/" },
    },
    {
      name: "cli-talks-http-only",
      comment:
        "apps/cli folds the contract's specs and calls HTTP (and domain's pure functions): never kernel, application, adapters or another app.",
      severity: "error",
      from: { path: "^apps/cli/" },
      to: { path: "^packages/(kernel|application|adapters)/|^apps/(api|web)/" },
    },
    {
      name: "apps-do-not-import-each-other",
      comment: "an app is a leaf: it shares code through packages, never through another app.",
      severity: "error",
      from: { path: "^apps/([a-z0-9-]+)/" },
      to: { path: "^apps/([a-z0-9-]+)/", pathNot: "^apps/$1/" },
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
        "effect's HTTP, HTTP API and AI (MCP) modules are the edges' transport: only apps/api/src/edge-* imports them.",
      severity: "error",
      from: { path: "^(packages|apps)/", pathNot: "^apps/api/src/edge-[a-z0-9-]+(/|\\.ts$)" },
      to: { path: effectEngine("http|http-api|ai") },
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
        "the web's behaviour library is Radix (`radix-ui`, decision D92; Avara UI stands on it) and it stays inside apps/web/src/shared/ui: a screen gets behaviour through a shared/ui component, so the library can change without the screens. React Aria and the internationalized date package are gone and stay gone, anywhere.",
      severity: "error",
      from: { path: SRC },
      to: {
        path: npm(
          "react-aria[a-z0-9-]*|react-stately|@react-aria/[a-z0-9-]+|@react-stately/[a-z0-9-]+|@react-types/[a-z0-9-]+|@internationalized/[a-z0-9-]+",
        ),
      },
    },
    {
      name: "headless-base",
      comment:
        "Radix (`radix-ui`, `@radix-ui/*`) and react-day-picker (shadcn's `calendar`) are imported by apps/web/src/shared/ui only: a screen does not import the headless library.",
      severity: "error",
      from: { path: SRC, pathNot: "^apps/web/src/shared/ui/" },
      to: { path: npm("radix-ui|@radix-ui/[a-z0-9-]+|react-day-picker") },
    },
    {
      name: "headless-base",
      comment:
        "Base UI (`@base-ui/react`) is on its way out (D92): only the 20 files of apps/web/src/shared/ui listed here still import it, until the shared components are replaced by Avara items on Radix; no other file, new or old, imports it. The list shrinks to nothing and then this rule forbids the package everywhere.",
      severity: "error",
      from: {
        path: SRC,
        pathNot:
          "^apps/web/src/shared/ui/(alert-dialog|bottom-sheet|button|checkbox|choice-group|confirm-dialog|drawer|file-pick|full-layer|input|item|pressable|progress|segmented|separator|switch|text-field|toast|toggle-group|toggle)\\.tsx$",
      },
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
      name: "headless-base",
      comment:
        "the wheels of the time sheet (`@ncdai/react-wheel-picker`) are imported by one adapter file, apps/web/src/shared/ui/wheel-picker.tsx: the sheet and the screens get wheels through it, so the library can change without them.",
      severity: "error",
      from: { path: SRC, pathNot: "^apps/web/src/shared/ui/wheel-picker\\.tsx$" },
      to: { path: npm("@ncdai/react-wheel-picker") },
    },
    {
      name: "qa-only-at-qa-entry",
      comment:
        "the test sign-in and the request clock exist on the DEV Worker only: the code of them (apps/api/src/app-layer-qa.ts, packages/adapters/src/account-better-auth/qa.ts, apps/web/src/pages/login/ui/qa-login.tsx) is imported by the dev entry (apps/api/src/main-qa.ts) and by the login page's build-time switch, and by nothing else, so the production entry cannot reach it.",
      severity: "error",
      from: {
        path: "^(packages|apps)/",
        pathNot: [
          "^apps/api/src/(main-qa|app-layer-qa)\\.ts$",
          "^packages/adapters/src/account-better-auth/qa\\.ts$",
          "^apps/web/src/pages/login/ui/(qa-login|login-page)\\.tsx$",
        ],
      },
      to: {
        path: [
          "^apps/api/src/(main-qa|app-layer-qa)\\.ts$",
          "^packages/adapters/src/account-better-auth/qa\\.ts$",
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
      path: "(^|/)(test|e2e)/fixtures/|^(packages|apps)/[a-z0-9-]+/(dist|dist-qa|\\.wrangler)/",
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
