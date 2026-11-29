/**
 * `bun run deploy:prod`: builds the web app, applies the D1 migrations to the production database, and deploys the Worker
 * as `nabom-log` on nabom.chorok.day (custom domain) with its assets (`apps/web/dist`). Personal profile only
 * (`lib/cf-profile.ts`). The secrets are not touched: they are set with `cf` / `wrangler secret bulk`.
 *
 * `--config wrangler.jsonc` is explicit: a `vp build` of the Worker leaves a redirect to the dev build, which a plain
 * `wrangler deploy` would follow.
 *
 * Before anything changes it refuses a migration that does not only add (`lib/migration-safety.ts`) and records the D1 Time
 * Travel bookmark of the moment in `.deploy-bookmarks.log`: the way back for the data is
 * `wrangler d1 time-travel restore nabom-log --bookmark <bookmark>`.
 *
 * Smoke check after it: `curl https://nabom.chorok.day/v1/status`.
 * Rollback: `wrangler rollback --config wrangler.jsonc --env production` in apps/api (the previous Worker version). The
 * migrations only add, so the previous version runs on the new schema; data is not rolled back by it.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { personalEnv } from "./lib/cf-profile.ts";
import { unsafeMigrationsIn } from "./lib/migration-safety.ts";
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

// 1. migrations only add: a drop or a rename would break the Worker that runs while they are applied, and the one a rollback puts back
const unsafe = unsafeMigrationsIn(ROOT);
if (unsafe.length > 0) {
  for (const found of unsafe) console.error(`${found.migration}: ${found.why}: ${found.statement}`);
  console.error(
    "deploy:prod refuses a migration that does not only add (`-- destructive-ok: <why>` in it says it is meant)",
  );
  process.exit(1);
}

// 2. where the data is right now, so a migration or a Worker that goes wrong can be undone: D1 Time Travel keeps the
// database's state for thirty days, and `wrangler d1 time-travel restore nabom-log --bookmark <this>` puts it back
const bookmark = spawnSync(
  wrangler,
  [
    "d1",
    "time-travel",
    "info",
    "nabom-log",
    "--config",
    "wrangler.jsonc",
    "--env",
    "production",
    "--json",
  ],
  { cwd: api, env, encoding: "utf8" },
);
if (bookmark.status !== 0) {
  console.error(
    `the Time Travel bookmark was not read (exit ${String(bookmark.status)}): deploy:prod stops before it changes anything`,
  );
  console.error(bookmark.stderr);
  process.exit(1);
}
const marked = `${new Date().toISOString()} ${bookmark.stdout.trim().replaceAll(/\s+/g, " ")}\n`;
appendFileSync(resolve(ROOT, ".deploy-bookmarks.log"), marked);
console.log(`before this deploy (kept in .deploy-bookmarks.log): ${marked.trim()}`);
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
