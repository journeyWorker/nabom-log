/**
 * `bun run deploy:track`: deploys the PostHog reverse proxy (`apps/track`) as `nabom-track` on track.chorok.day (custom
 * domain; the chorok.day zone is on the account of the `personal` profile, `lib/cf-profile.ts`).
 *
 * Smoke check after it: `curl -s -o /dev/null -w '%{http_code}\n' https://track.chorok.day/static/array.js` is 200, and
 * `curl -s -X POST https://track.chorok.day/flags/?v=2 -d '{}'` answers JSON from PostHog.
 * Before the deploy it keeps the version that takes the traffic, with the command that gives it all the traffic again, in
 * `.deploy-bookmarks.log` (`lib/deploy-guards.ts`), and does not deploy when it cannot read it.
 * Rollback (NOT YET TRIED): the command printed before the deploy. Or delete the Worker: the web app keeps working without it
 * (its events are lost until it is back, nothing else depends on them).
 */
import { resolve } from "node:path";
import { personalCf } from "./lib/cf-profile.ts";
import { keepWayBack } from "./lib/deploy-guards.ts";
import { ROOT } from "./lib/run.ts";

const cf = personalCf("deploy:track");
keepWayBack(cf, "deploy:track", "nabom-track");
cf.run(["deploy", "--mode", "prod"], { cwd: resolve(ROOT, "apps/track") });
