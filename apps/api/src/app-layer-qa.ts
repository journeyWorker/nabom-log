/**
 * The DEV Worker's own composition root (docs/agents/qa.md): the product's app, plus what only a place for testing has.
 * Imported by `main-qa.ts` and by nothing else; the production Worker (`main.ts`) never reaches this file.
 *
 * - `POST /api/qa/login {persona}`: signs a test account in with better-auth's own email sign-in and answers with its
 *   session cookie; `POST /api/qa/reset {persona}`: a new start for one; `GET /api/qa/personas`: who they are.
 * - `x-qa-now: <epoch ms>` on any request: the app answers it as if it were that moment, so the seed can live three weeks
 *   in a minute through the app's own operations (a routine can only be made today, a sticker only for a day that has come).
 *   The clock of one request is that value; every other request sees the real one.
 * - the test account of the operator is on the operator list.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { QA_OPERATOR_EMAILS, QA_PERSONAS, isQaPersona, makeQa } from "@nabom/adapters/qa";
import { Clock, Effect } from "effect";
import { type Bindings, type Options, webHandler } from "./app-layer.ts";

const NOW_HEADER = "x-qa-now";

const real = Effect.runSync(Clock.clockWith(Effect.succeed));
const asOf = new AsyncLocalStorage<number>();
const nowMs = (): number => asOf.getStore() ?? real.currentTimeMillisUnsafe();

/** The real clock, but wall time reads the moment the request names. Time that passes (sleeps, durations) is real. */
const clock: Clock.Clock = {
  currentTimeMillisUnsafe: nowMs,
  currentTimeMillis: Effect.sync(nowMs),
  currentTimeNanosUnsafe: () => BigInt(nowMs()) * 1_000_000n,
  currentTimeNanos: Effect.sync(() => BigInt(nowMs()) * 1_000_000n),
  monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
  monotonicTimeNanos: real.monotonicTimeNanos,
  sleep: (duration) => real.sleep(duration),
};

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const personaOf = async (request: Request) => {
  // failure-policy: a body that is not JSON is a request with no persona, which the caller answers with 400
  const body: unknown = await request.json().catch(() => undefined);
  const key = typeof body === "object" && body !== null ? Reflect.get(body, "persona") : undefined;
  return isQaPersona(key) ? key : undefined;
};

/** The bindings of the dev Worker with the test account of the operator on its operator list. */
export const qaBindings = (bindings: Bindings): Bindings => ({
  ...bindings,
  OPERATOR_EMAILS: [bindings.OPERATOR_EMAILS, ...QA_OPERATOR_EMAILS]
    .filter((list) => list !== "")
    .join(","),
});

/** The app of the dev Worker: the product's app, the test routes, and the request clock. */
export const qaWebHandler = (bindings: Bindings, options: Options = {}) => {
  const own = qaBindings(bindings);
  const web = webHandler(own, { ...options, clock });
  const qa = makeQa({
    db: own.DB,
    baseURL: own.PUBLIC_BASE_URL,
    secret: own.BETTER_AUTH_SECRET,
    google: { clientId: own.GOOGLE_CLIENT_ID, clientSecret: own.GOOGLE_CLIENT_SECRET },
    trustedOrigins: [],
    mayJoin: () => Promise.resolve(false),
  });
  const handler = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/qa/personas" && request.method === "GET")
      return json(
        200,
        Object.entries(QA_PERSONAS).map(([persona, who]) => ({
          persona,
          email: who.email,
          about: who.about,
          operator: who.operator,
        })),
      );
    if (pathname === "/api/qa/login" && request.method === "POST") {
      const persona = await personaOf(request);
      return persona === undefined
        ? json(400, { error: `persona is one of ${Object.keys(QA_PERSONAS).join(", ")}` })
        : qa.login(persona, request.headers);
    }
    if (pathname === "/api/qa/reset" && request.method === "POST") {
      const persona = await personaOf(request);
      if (persona === undefined)
        return json(400, { error: `persona is one of ${Object.keys(QA_PERSONAS).join(", ")}` });
      await qa.reset(persona);
      return json(200, { ok: true });
    }
    const named = Number(request.headers.get(NOW_HEADER));
    return Number.isFinite(named) && named > 0
      ? asOf.run(named, () => web.handler(request))
      : web.handler(request);
  };
  return { ...web, handler };
};
