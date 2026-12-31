/**
 * The entry of the DEV Worker (`bun run deploy:dev`): the product's Worker with the test sign-in and the request clock of
 * `app-layer-qa.ts`. The production Worker's entry is `main.ts`, which does not reach any of it.
 */
import { env, waitUntil } from "cloudflare:workers";
import { elapsedMs, qaWebHandler } from "./app-layer-qa.ts";
import { exceptionReporterOf } from "./exception-report.ts";
import { withAppPage } from "./app-page.ts";
import { logged } from "./request-log.ts";
import { jobsOf, scheduledOf } from "./worker.ts";

const web = qaWebHandler(env, {
  waitUntil,
  reportException: exceptionReporterOf(env, {
    send: (url, init) => fetch(url, init),
    waitUntil,
  }),
});

export const DataJobs = jobsOf(web);

/* a screen opened by its address is the app's page; every other path the build's files do not have is the server's (D133) */
const serve = withAppPage(env.ASSETS, web.handler);

export default {
  fetch: (request: Request): Promise<Response> => logged(request, serve, elapsedMs),
  scheduled: scheduledOf(web, elapsedMs),
} satisfies ExportedHandler<Env>;
