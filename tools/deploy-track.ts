/**
 * `bun run deploy:track`: deploys the PostHog reverse proxy (`apps/track`) as `nabom-track` on track.chorok.day (custom
 * domain; the chorok.day zone is on the account of the `personal` profile, `lib/cf-profile.ts`). The first deploy makes the
 * DNS record and the certificate for the domain, which takes a minute.
 *
 * Smoke check after it: `curl -s -o /dev/null -w '%{http_code}\n' https://track.chorok.day/static/array.js` is 200, and
 * `curl -s -X POST https://track.chorok.day/flags/?v=2 -d '{}'` answers JSON from PostHog.
 * Rollback (NOT YET TRIED): find the version that was good, then give it all the traffic.
 *   node_modules/.bin/cf workers versions list --worker nabom-track --profile personal
 *   node_modules/.bin/cf workers deployments create --worker nabom-track --strategy percentage \
 *     --versions '[{"version_id":"<version id>","percentage":100}]' --profile personal
 * Or delete the Worker: the web app keeps working without it (its events are lost until it is back, nothing else depends on
 * them).
 */
import { resolve } from "node:path";
import { personalCf } from "./lib/cf-profile.ts";
import { ROOT } from "./lib/run.ts";

personalCf("deploy:track").run(["deploy", "--mode", "prod"], { cwd: resolve(ROOT, "apps/track") });
