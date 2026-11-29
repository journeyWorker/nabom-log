/**
 * `bun run deploy:prod`: builds the web app, applies the D1 migrations to the production database, and deploys the Worker
 * as `nabom-log` on nabom.chorok.day (custom domain) with its assets (`apps/web/dist`). Personal profile only
 * (`lib/cf-profile.ts`). The secrets are not touched: they are set with `cf` / `wrangler secret bulk`.
 *
 * `--config wrangler.jsonc` is explicit: a `vp build` of the Worker leaves a redirect to the dev build, which a plain
 * `wrangler deploy` would follow.
 *
 * Smoke check after it: `curl https://nabom.chorok.day/v1/status`.
 * Rollback: `wrangler rollback --config wrangler.jsonc --env production` in apps/api (the previous Worker version). The
 * migrations only add, so the previous version runs on the new schema; data is not rolled back by it.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { personalEnv } from "./lib/cf-profile.ts";
import { posthogEnv } from "./lib/posthog-env.ts";

const ROOT = resolve(import.meta.dirname, "..");
const env = personalEnv("deploy:prod");
/** The public values PostHog needs on the Worker, as `--var` for wrangler; none when the build has no key. */
const posthog = posthogEnv();
const posthogVars =
  posthog === undefined
    ? []
    : ["--var", `POSTHOG_KEY:${posthog.key}`, "--var", `POSTHOG_HOST:${posthog.host}`];

const run = (
  cwd: string,
  command: string,
  args: ReadonlyArray<string>,
  runEnv: NodeJS.ProcessEnv = process.env,
) => {
  const result = spawnSync(command, [...args], { cwd, env: runEnv, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`${command} ${args.join(" ")} failed (exit ${String(result.status)})`);
    process.exit(result.status ?? 1);
  }
};

const wrangler = resolve(ROOT, "node_modules/.bin/wrangler");
const api = resolve(ROOT, "apps/api");
// The production web build never carries the test sign-in, whatever the shell exports.
const { VITE_QA_LOGIN: _qa, ...webEnv } = process.env;
run(resolve(ROOT, "apps/web"), resolve(ROOT, "node_modules/.bin/vp"), ["build"], webEnv);
run(
  api,
  wrangler,
  [
    "d1",
    "migrations",
    "apply",
    "nabom-log",
    "--config",
    "wrangler.jsonc",
    "--env",
    "production",
    "--remote",
  ],
  env,
);
run(
  api,
  wrangler,
  ["deploy", "--config", "wrangler.jsonc", "--env", "production", ...posthogVars],
  env,
);
