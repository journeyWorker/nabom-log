/**
 * The entry of the DEV Worker (`bun run deploy:dev`): the product's Worker with the test sign-in and the request clock of
 * `app-layer-qa.ts`. The production Worker's entry is `main.ts`, which does not reach any of it.
 */
import { env } from "cloudflare:workers";
import { qaWebHandler } from "./app-layer-qa.ts";
import { jobsOf, scheduledOf } from "./worker.ts";

const web = qaWebHandler(env);

export const DataJobs = jobsOf(web);

export default {
  fetch: (request: Request): Promise<Response> => web.handler(request),
  scheduled: scheduledOf(web),
} satisfies ExportedHandler<Env>;
