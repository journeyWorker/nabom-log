/**
 * `bun run deploy:dev`: builds the web app for the dev Worker (with the test sign-in: `VITE_QA_LOGIN=1`, into
 * `apps/web/dist-qa`) and the dev Worker over it (`src/main-qa.ts`: the product's Worker plus the test sign-in and the
 * request clock), applies the D1 migrations to the dev database and deploys what was built as `nabom-log-dev` (workers.dev),
 * with the `cf` the catalog pins on the account of the `personal` profile (`lib/cf-profile.ts`). Production is
 * `deploy-prod.ts`: another mode (`apps/api/cloudflare.config.ts`), so another entry (`src/main.ts`) and another web build,
 * neither of which has the test sign-in (docs/agents/qa.md). The secrets of the Worker stay as they are.
 * The files of the build that is live go up with it, so a page of that build still finds them (`lib/previous-assets.ts`);
 * it does not start to change anything when it cannot read their names.
 *
 * Before anything changes it keeps the version that takes the traffic, with the command that gives it all the traffic again,
 * in `.deploy-bookmarks.log` (`lib/deploy-guards.ts`); it does not start when it cannot read it, and it does not deploy
 * while a migration is still waiting.
 *
 * Rollback of a bad deploy, data untouched: the command printed before the deploy (tried on this Worker, back and forward
 * again, 2026-12-22).
 */
import { resolve } from "node:path";
import { personalCf } from "./lib/cf-profile.ts";
import { DATABASES, migrationCommands } from "./lib/d1.ts";
import { keepWayBack, refuseWaitingMigrations } from "./lib/deploy-guards.ts";
import { carryLiveAssets } from "./lib/previous-assets.ts";
import { bin, ROOT, run } from "./lib/run.ts";

const API = resolve(ROOT, "apps/api");
const cf = personalCf("deploy:dev");
keepWayBack(cf, "deploy:dev", "nabom-log-dev");

run(bin("vp"), ["build", "--outDir", "dist-qa", "--emptyOutDir"], {
  cwd: resolve(ROOT, "apps/web"),
  env: { ...process.env, VITE_QA_LOGIN: "1" },
});
await carryLiveAssets(
  "deploy:dev",
  "https://nabom-log-dev.itmnext13.workers.dev",
  resolve(ROOT, "apps/web/dist-qa"),
);
cf.run(["build", "--mode", "dev"], { cwd: API });
// the migrations only add: the Worker that runs now keeps running on the new schema until the deploy below replaces it
for (const command of migrationCommands(DATABASES.dev)) cf.run(command);
refuseWaitingMigrations(cf, "deploy:dev", DATABASES.dev);
// `--prebuilt` with the mode: what was built above, and `cf` refuses a build of another mode
cf.run(["deploy", "--prebuilt", "--mode", "dev"], { cwd: API });
