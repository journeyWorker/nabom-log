import { env, waitUntil } from "cloudflare:workers";
import { fetchOf, postHogReporterOf, webHandler } from "./app-layer.ts";
import { withAppPage } from "./app-page.ts";
import { jobsOf, scheduledOf } from "./worker.ts";

// Built once per isolate, at module scope: Effect's fibers belong to the layer, not to one request.
const web = webHandler(env, {
  waitUntil,
  reportException: postHogReporterOf(env, waitUntil),
});

export const DataJobs = jobsOf(web);

/* a screen opened by its address is the app's page; every other path the build's files do not have is the server's (D133) */
const serve = withAppPage(env.ASSETS, web.handler);

/* what the log lines time a request and a Cron task with */
const now = (): number => performance.now();

export default {
  fetch: fetchOf(serve, now),
  scheduled: scheduledOf(web, now),
} satisfies ExportedHandler<Env>;
