/**
 * The reverse proxy of PostHog (US cloud) the way PostHog documents it for Cloudflare: `/static/*` (the recorder and the
 * other scripts the page loads) comes from the asset host and is kept at the edge, everything else (`/e`, `/i/v0/e`,
 * `/flags`, `/s` for session recordings) is sent on to the ingest host. The `Host` is the target's (a `fetch` to the
 * target's URL sets it), and the cookies the page sent to this domain are not passed on.
 */
import { Effect, Schema } from "effect";

export const INGEST_HOST = "us.i.posthog.com";
export const ASSET_HOST = "us-assets.i.posthog.com";

const STATIC_PREFIX = "/static/";

/**
 * The paths of PostHog's own that a page of the app uses: events, the flags question, recordings, the loader's config and
 * the scripts. Any other path is not forwarded, so this domain is not an open door to everything PostHog's hosts answer.
 */
const ALLOWED =
  /^\/(?:static\/|array\/|e\/?$|i\/v0\/e\/?$|batch\/?$|capture\/?$|flags\/?$|decide\/?$|s\/?$|engage\/?$)/;
const METHODS = new Set(["GET", "HEAD", "POST", "OPTIONS"]);
/** A recording is the largest thing a page sends; a request over this is refused before it is read. */
export const MAX_BODY_BYTES = 5 * 1024 * 1024;

/** What the proxy needs of the Workers runtime: `fetch` and the edge cache, so a test can put its own in their place. */
export interface Upstream {
  readonly fetch: (request: Request) => Promise<Response>;
  readonly cache: Pick<Cache, "match" | "put">;
}

/** PostHog, or the edge cache in front of it, did not answer: `cause` is what it threw. */
export class UpstreamFailed extends Schema.TaggedError<UpstreamFailed>()("UpstreamFailed", {
  cause: Schema.Defect(),
}) {}

const askUpstream = <A>(ask: () => Promise<A>) =>
  Effect.tryPromise({ try: ask, catch: (cause) => new UpstreamFailed({ cause }) });

const refuse = (status: number, text: string): Response =>
  new Response(text, { status, headers: { "content-type": "text/plain" } });

/** The request as it goes upstream: the target's address, and none of the cookies the page sent to this domain. */
const forwardedOf = (request: Request, target: URL): Request => {
  const forwarded = new Request(target, request);
  forwarded.headers.delete("cookie");
  return forwarded;
};

export const proxy = (
  request: Request,
  upstream: Upstream,
  ctx: Pick<ExecutionContext, "waitUntil">,
): Effect.Effect<Response> =>
  Effect.gen(function* () {
    const url = new URL(request.url);
    if (!METHODS.has(request.method)) return refuse(405, "method not allowed");
    if (!ALLOWED.test(url.pathname)) return refuse(404, "not found");
    if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES)
      return refuse(413, "too large");
    const isStatic = url.pathname.startsWith(STATIC_PREFIX);
    const target = new URL(
      url.pathname + url.search,
      `https://${isStatic ? ASSET_HOST : INGEST_HOST}`,
    );
    const forward = askUpstream(() => upstream.fetch(forwardedOf(request, target)));
    if (!isStatic || request.method !== "GET") return yield* forward;
    const kept = yield* askUpstream(() => upstream.cache.match(request));
    if (kept !== undefined) return kept;
    const answer = yield* forward;
    if (answer.ok) ctx.waitUntil(upstream.cache.put(request, answer.clone()));
    return answer;
  }).pipe(
    // PostHog not answering is the app's loss of events, not the proxy's crash: a 502 the page's SDK retries or drops
    Effect.catchTag("UpstreamFailed", () =>
      Effect.succeed(refuse(502, "the analytics service did not answer")),
    ),
  );
