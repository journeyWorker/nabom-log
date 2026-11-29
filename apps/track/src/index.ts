/**
 * The reverse proxy of PostHog (US cloud) the way PostHog documents it for Cloudflare: `/static/*` (the recorder and the
 * other scripts the page loads) comes from the asset host and is kept at the edge, everything else (`/e`, `/i/v0/e`,
 * `/flags`, `/s` for session recordings) is sent on to the ingest host. The `Host` is the target's (a `fetch` to the
 * target's URL sets it), and the cookies the page sent to this domain are not passed on.
 */
export const INGEST_HOST = "us.i.posthog.com";
export const ASSET_HOST = "us-assets.i.posthog.com";

const STATIC_PREFIX = "/static/";

/** What the proxy needs of the Workers runtime: `fetch` and the edge cache, so a test can put its own in their place. */
export interface Upstream {
  readonly fetch: (request: Request) => Promise<Response>;
  readonly cache: Pick<Cache, "match" | "put">;
}

export const proxy = async (
  request: Request,
  upstream: Upstream,
  ctx: Pick<ExecutionContext, "waitUntil">,
): Promise<Response> => {
  const url = new URL(request.url);
  const isStatic = url.pathname.startsWith(STATIC_PREFIX);
  const target = new URL(
    url.pathname + url.search,
    `https://${isStatic ? ASSET_HOST : INGEST_HOST}`,
  );
  if (isStatic && request.method === "GET") {
    const kept = await upstream.cache.match(request);
    if (kept !== undefined) return kept;
    const answer = await upstream.fetch(new Request(target, request));
    if (answer.ok) ctx.waitUntil(upstream.cache.put(request, answer.clone()));
    return answer;
  }
  const forwarded = new Request(target, request);
  forwarded.headers.delete("cookie");
  return upstream.fetch(forwarded);
};

export default {
  fetch: (request: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> =>
    proxy(request, { fetch: (forwarded) => fetch(forwarded), cache: caches.default }, ctx),
} satisfies ExportedHandler;
