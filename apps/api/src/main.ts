import { env, waitUntil } from "cloudflare:workers";
import { webHandler } from "./app-layer.ts";
import { exceptionReporterOf } from "./exception-report.ts";
import { withAppPage } from "./app-page.ts";
import { logged } from "./request-log.ts";
import { jobsOf, scheduledOf } from "./worker.ts";

// Built once per isolate, at module scope: Effect's fibers belong to the layer, not to one request.
const web = webHandler(env, {
  waitUntil,
  reportException: exceptionReporterOf(env, {
    send: (url, init) => fetch(url, init),
    waitUntil,
  }),
});

export const DataJobs = jobsOf(web);

/* a screen opened by its address is the app's page; every other path the build's files do not have is the server's (D133) */
const serve = withAppPage(env.ASSETS, web.handler);

/* what the log lines time a request and a Cron task with */
const now = (): number => performance.now();

export default {
  fetch: (request: Request): Promise<Response> => logged(request, serve, now),
  scheduled: scheduledOf(web, now),
} satisfies ExportedHandler<Env>;
