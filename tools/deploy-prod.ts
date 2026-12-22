/**
 * `bun run deploy:prod`: builds the web app and the Worker over it, applies the D1 migrations to the production database,
 * and deploys what was built as `nabom-log` on nabom.chorok.day (custom domain) with its assets (`apps/web/dist`). Personal
 * profile only (`lib/cf-profile.ts`). The secrets are not touched: they are set with `cf workers secrets update`.
 *
 * Before anything changes it refuses a migration that does not only add (`lib/migration-safety.ts`) and records the D1 Time
 * Travel bookmark of the moment in `.deploy-bookmarks.log`: the way back for the data (NOT YET TRIED with `cf`) is
 *   node_modules/.bin/cf d1 time-travel restore <database id, lib/d1.ts> --bookmark <bookmark> --profile personal
 *
 * Smoke check after it: `curl https://nabom.chorok.day/v1/status`.
 * Rollback of the Worker (NOT YET TRIED): find the version that was good, then give it all the traffic.
 *   node_modules/.bin/cf workers versions list --worker nabom-log --profile personal
 *   node_modules/.bin/cf workers deployments create --worker nabom-log --strategy percentage \
 *     --versions '[{"version_id":"<version id>","percentage":100}]' --profile personal
 * The migrations only add, so the previous version runs on the new schema; data is not rolled back by it.
 */
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { personalCf } from "./lib/cf-profile.ts";
import { DATABASES, migrationCommands } from "./lib/d1.ts";
import { unsafeMigrationsIn } from "./lib/migration-safety.ts";
import { bin, ROOT, run } from "./lib/run.ts";

const API = resolve(ROOT, "apps/api");
const cf = personalCf("deploy:prod");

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
// database's state for thirty days, and `cf d1 time-travel restore` puts this bookmark back
const bookmark = cf.read(["d1", "time-travel", "get-bookmark", DATABASES.production.id]);
if (!/"bookmark":\s*"[^"]+"/.test(bookmark)) {
  console.error(
    `the Time Travel bookmark was not read: deploy:prod stops before it changes anything\n${bookmark}`,
  );
  process.exit(1);
}
const marked = `${new Date().toISOString()} ${bookmark.trim().replaceAll(/\s+/g, " ")}\n`;
appendFileSync(resolve(ROOT, ".deploy-bookmarks.log"), marked);
console.log(`before this deploy (kept in .deploy-bookmarks.log): ${marked.trim()}`);

// 3. both builds come before the migrations, so one that fails leaves production as it was.
// The production web build never carries the test sign-in, whatever the shell exports.
const { VITE_QA_LOGIN: _qa, ...webEnv } = process.env;
run(bin("vp"), ["build"], { cwd: resolve(ROOT, "apps/web"), env: webEnv });
cf.run(["build", "--mode", "prod"], { cwd: API });

for (const command of migrationCommands(DATABASES.production)) cf.run(command);
// `--prebuilt` with the mode: what was built above, and `cf` refuses a build of another mode
cf.run(["deploy", "--prebuilt", "--mode", "prod"], { cwd: API });
