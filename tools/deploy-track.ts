/**
 * `bun run deploy:track`: deploys the PostHog reverse proxy (`apps/track`) as `nabom-track` on track.chorok.day (custom
 * domain; the chorok.day zone is on the account of the `personal` profile, `lib/cf-profile.ts`). The first deploy makes the
 * DNS record and the certificate for the domain, which takes a minute.
 *
 * Smoke check after it: `curl -s -o /dev/null -w '%{http_code}\n' https://track.chorok.day/static/array.js` is 200, and
 * `curl -s -X POST https://track.chorok.day/flags/?v=2 -d '{}'` answers JSON from PostHog.
 * Rollback: `wrangler rollback --config wrangler.jsonc` in apps/track (the previous version), or delete the Worker: the
 * web app keeps working without it (its events are lost until it is back, nothing else depends on them).
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { personalEnv } from "./lib/cf-profile.ts";

const ROOT = resolve(import.meta.dirname, "..");
const env = personalEnv("deploy:track");

const result = spawnSync(
  resolve(ROOT, "node_modules/.bin/wrangler"),
  ["deploy", "--config", "wrangler.jsonc"],
  { cwd: resolve(ROOT, "apps/track"), env, stdio: "inherit" },
);
if (result.status !== 0) {
  console.error(`wrangler deploy failed (exit ${String(result.status)})`);
  process.exit(result.status ?? 1);
}
