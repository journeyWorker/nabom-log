import { Effect } from "effect";
import { proxy } from "./proxy.ts";

/** The Worker of track.chorok.day: the proxy over the platform's `fetch` and its edge cache. */
export default {
  fetch: (request: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> =>
    Effect.runPromise(
      proxy(request, { fetch: (forwarded) => fetch(forwarded), cache: caches.default }, ctx),
    ),
} satisfies ExportedHandler;
