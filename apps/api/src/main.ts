import { env, waitUntil } from "cloudflare:workers";
import { webHandler } from "./app-layer.ts";
import { exceptionReporterOf } from "./exception-report.ts";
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

export default {
  fetch: (request: Request): Promise<Response> => logged(request, web.handler),
  scheduled: scheduledOf(web),
} satisfies ExportedHandler<Env>;
