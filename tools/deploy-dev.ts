/**
 * `bun run deploy:dev`: builds the web app for the dev Worker (with the test sign-in: `VITE_QA_LOGIN=1`, into
 * `apps/web/dist-qa`), applies the D1 migrations to the dev database and deploys the dev entry (`src/main-qa.ts`: the
 * product's Worker plus the test sign-in and the request clock) as `nabom-log-dev` (workers.dev) with wrangler, the version
 * the catalog pins, on the Cloudflare account of the `personal` profile (`lib/cf-profile.ts`). Production is `deploy-prod.ts`:
 * another entry (`src/main.ts`) and another web build, neither of which has the test sign-in (docs/agents/qa.md).
 *
 * Rollback of a bad deploy: `wrangler rollback` in apps/api (the previous Worker version), data is untouched.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { personalEnv } from "./lib/cf-profile.ts";
import { posthogEnv } from "./lib/posthog-env.ts";

const API = resolve(import.meta.dirname, "../apps/api");
const WEB = resolve(import.meta.dirname, "../apps/web");
const env = personalEnv("deploy:dev");
/** The public values PostHog needs on the Worker, as `--var` for wrangler; none when the build has no key. */
const posthog = posthogEnv();
const posthogVars =
  posthog === undefined
    ? []
    : ["--var", `POSTHOG_KEY:${posthog.key}`, "--var", `POSTHOG_HOST:${posthog.host}`];

const run = (
  command: string,
  args: ReadonlyArray<string>,
  runEnv: NodeJS.ProcessEnv = process.env,
  cwd: string = API,
) => {
  const result = spawnSync(command, [...args], { cwd, env: runEnv, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`${command} ${args.join(" ")} failed (exit ${String(result.status)})`);
    process.exit(result.status ?? 1);
  }
};

run(
  "../../node_modules/.bin/vp",
  ["build", "--outDir", "dist-qa", "--emptyOutDir"],
  { ...process.env, VITE_QA_LOGIN: "1" },
  WEB,
);
// the migrations only add: the Worker that runs now keeps running on the new schema until the deploy below replaces it
run(
  "../../node_modules/.bin/wrangler",
  ["d1", "migrations", "apply", "nabom-log-dev", "--remote"],
  env,
);
run(
  "../../node_modules/.bin/wrangler",
  [
    "d1",
    "migrations",
    "apply",
    "nabom-log-dev",
    "--remote",
    "--config",
    "wrangler.qa-migrations.jsonc",
  ],
  env,
);
// `--config wrangler.jsonc` is explicit (a `vp build` of the Worker leaves a redirect to its own build); the entry and the assets are the dev ones
run(
  "../../node_modules/.bin/wrangler",
  [
    "deploy",
    "src/main-qa.ts",
    "--config",
    "wrangler.jsonc",
    "--assets",
    "../web/dist-qa",
    ...posthogVars,
  ],
  env,
);
