import { env } from "cloudflare:workers";
import { webHandler } from "./app-layer.ts";
import { jobsOf, scheduledOf } from "./worker.ts";

// Built once per isolate, at module scope: Effect's fibers belong to the layer, not to one request.
const web = webHandler(env);

export const DataJobs = jobsOf(web);

export default {
  fetch: (request: Request): Promise<Response> => web.handler(request),
  scheduled: scheduledOf(web),
} satisfies ExportedHandler<Env>;
