/**
 * `bun run deploy:prod`: builds the web app and the Worker over it, applies the D1 migrations to the production database,
 * and deploys what was built: first the app's files as `nabom-files` (`apps/files`, the route nabom.chorok.day/assets/*), so
 * they are there before a page names them, then `nabom-log` on nabom.chorok.day (custom domain) with its assets
 * (`apps/web/dist`). Personal profile only (`lib/cf-profile.ts`). The secrets are not touched: they are set with `cf workers secrets update`.
 * Both are given the files of the build that is live too, so a page of that build still finds them (`lib/previous-assets.ts`);
 * it does not start to change anything when it cannot read their names.
 *
 * Before anything changes it refuses a migration that does not only add (`lib/migration-safety.ts`), and keeps the way back
 * in `.deploy-bookmarks.log` (`lib/deploy-guards.ts`): the D1 Time Travel bookmark of the moment, and the version of the
 * Worker that takes the traffic with the command that gives it all the traffic again. It does not start when it cannot read
 * them, and it does not deploy while a migration is still waiting. The way back for the data (NOT YET TRIED with `cf`) is
 *   node_modules/.bin/cf d1 time-travel restore <database id, lib/d1.ts> --bookmark <bookmark> --profile personal
 *
 * Smoke check after it: `curl https://nabom.chorok.day/v1/status`.
 * Rollback of the Worker (NOT YET TRIED): the command printed before the deploy. The migrations only add, so the previous
 * version runs on the new schema; data is not rolled back by it. The files need no rollback with it: `nabom-files` holds
 * those of the version before too, and what it does not have it asks of `nabom-log`. To be without it, delete it:
 * `node_modules/.bin/cf workers delete nabom-files --profile personal` takes its route away too, and `nabom-log` answers for
 * its files as before, until the next deploy:prod makes it again.
 */
import { resolve } from "node:path";
import { personalCf } from "./lib/cf-profile.ts";
import { DATABASES, migrationCommands } from "./lib/d1.ts";
import { keepWayBack, keepWayBackOrNone, refuseWaitingMigrations } from "./lib/deploy-guards.ts";
import { unsafeMigrationsIn } from "./lib/migration-safety.ts";
import { carryLiveAssets } from "./lib/previous-assets.ts";
import { bin, ROOT, run } from "./lib/run.ts";

const API = resolve(ROOT, "apps/api");
const FILES = resolve(ROOT, "apps/files");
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

// 2. where the data is and which Worker runs right now, so a migration or a Worker that goes wrong can be undone: D1 Time
// Travel keeps the database's state for thirty days, and `cf d1 time-travel restore` puts this bookmark back
const bookmark = cf.read(["d1", "time-travel", "get-bookmark", DATABASES.production.id]);
if (!/"bookmark":\s*"[^"]+"/.test(bookmark)) {
  console.error(
    `the Time Travel bookmark was not read: deploy:prod stops before it changes anything\n${bookmark}`,
  );
  process.exit(1);
}
keepWayBack(cf, "deploy:prod", "nabom-log", bookmark.trim().replaceAll(/\s+/g, " "));
keepWayBackOrNone(cf, "deploy:prod", "nabom-files");

// 3. the builds come before the migrations, so one that fails leaves production as it was.
// The production web build never carries the test sign-in, whatever the shell exports.
const { VITE_QA_LOGIN: _qa, ...webEnv } = process.env;
run(bin("vp"), ["build"], { cwd: resolve(ROOT, "apps/web"), env: webEnv });
await carryLiveAssets("deploy:prod", "https://nabom.chorok.day", resolve(ROOT, "apps/web/dist"));
cf.run(["build", "--mode", "prod"], { cwd: API });
cf.run(["build", "--mode", "prod"], { cwd: FILES });

for (const command of migrationCommands(DATABASES.production)) cf.run(command);
refuseWaitingMigrations(cf, "deploy:prod", DATABASES.production);
// `--prebuilt` with the mode: what was built above, and `cf` refuses a build of another mode
cf.run(["deploy", "--prebuilt", "--mode", "prod"], { cwd: FILES });
cf.run(["deploy", "--prebuilt", "--mode", "prod"], { cwd: API });
