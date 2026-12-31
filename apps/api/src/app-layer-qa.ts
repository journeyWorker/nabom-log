/**
 * The DEV Worker's own composition root (docs/agents/qa.md): the product's app, plus what only a place for testing has.
 * Imported by `main-qa.ts` and by nothing else; the production Worker (`main.ts`) never reaches this file.
 *
 * - Owns reservation, registration, seed completion and sign-in for dev QA runs.
 * - `x-qa-now: <epoch ms>` on any request: the app answers it as if it were that moment, so the seed can live three weeks
 *   in a minute through the app's own operations (a routine can only be made today, a sticker only for a day that has come).
 *   The clock of one request is that value; every other request sees the real one.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { QA_PERSONA_KEYS, makeQa, qaJson } from "@nabom/adapters/qa";
import { StoreFailed } from "@nabom/kernel";
import { Clock, Effect } from "effect";
import { z } from "zod";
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

const RUNS = "/api/qa/runs";
const personaPath = /^\/api\/qa\/runs\/([^/]+)\/personas\/([^/]+)$/u;
const runId = z
  .string()
  .regex(/^[A-Za-z0-9-]{1,32}$/u)
  .transform((value) => value.toLowerCase());
const persona = z.enum(QA_PERSONA_KEYS);
const reserveInput = z
  .strictObject({ runId, personas: z.array(persona).min(1).max(3) })
  .refine(({ personas }) => new Set(personas).size === personas.length);
const loginInput = z.strictObject({ runId, persona });
const joinInput = z.strictObject({});
const finishInput = z.strictObject({ ready: z.boolean() });

// failure-policy: malformed JSON is an invalid QA request, before any database writes
const bodyOf = (request: Request): Promise<unknown> => request.json().catch(() => undefined);

/** What the dev Worker times its log lines with: `main-qa.ts` is no entry of `no-ambient-time`, so it is handed this. */
export const elapsedMs = (): number => performance.now();

/** The app of the dev Worker: the product's app, the test routes, and the request clock. */
export const qaWebHandler = (bindings: Bindings, options: Options = {}) => {
  const qa = makeQa(
    {
      db: bindings.DB,
      baseURL: bindings.PUBLIC_BASE_URL,
      secret: bindings.BETTER_AUTH_SECRET,
      google: { clientId: bindings.GOOGLE_CLIENT_ID, clientSecret: bindings.GOOGLE_CLIENT_SECRET },
      trustedOrigins: [],
      mayJoin: () => Promise.resolve(false),
    },
    (failure) =>
      Effect.runSync(
        Effect.logError("dev QA authentication rejected").pipe(Effect.annotateLogs(failure)),
      ),
    nowMs,
  );
  const web = webHandler(bindings, {
    ...options,
    clock,
    additionalOperator: (email) =>
      Effect.tryPromise({
        try: () => qa.hasOperator(email),
        catch: (cause) =>
          new StoreFailed({ message: `read operator membership: ${String(cause)}` }),
      }),
  });
  const handler = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    if (pathname === RUNS && request.method === "POST") {
      const input = reserveInput.safeParse(await bodyOf(request));
      if (!input.success) return qaJson(400, { error: "QA_RUN_INVALID" });
      return (await qa.reserve(input.data.runId, input.data.personas))
        ? qaJson(201, { runId: input.data.runId })
        : qaJson(409, { error: "QA_RUN_EXISTS" });
    }
    const match = personaPath.exec(pathname);
    if (match !== null && (request.method === "POST" || request.method === "PATCH")) {
      const input = loginInput.safeParse({ runId: match[1], persona: match[2] });
      if (!input.success) return qaJson(400, { error: "QA_PERSONA_INVALID" });
      if (request.method === "POST") {
        if (!joinInput.safeParse(await bodyOf(request)).success)
          return qaJson(400, { error: "QA_PERSONA_INVALID" });
        return qa.join(input.data.runId, input.data.persona, request.headers);
      }
      const result = finishInput.safeParse(await bodyOf(request));
      if (!result.success) return qaJson(400, { error: "QA_RESULT_INVALID" });
      return qa.finish(input.data.runId, input.data.persona, result.data.ready, request.headers);
    }
    if (pathname === "/api/qa/login" && request.method === "POST") {
      const input = loginInput.safeParse(await bodyOf(request));
      return input.success
        ? qa.login(input.data.runId, input.data.persona, request.headers)
        : qaJson(400, { error: "QA_LOGIN_INVALID" });
    }
    const named = Number(request.headers.get(NOW_HEADER));
    return Number.isFinite(named) && named > 0
      ? asOf.run(named, () => web.handler(request))
      : web.handler(request);
  };
  return { ...web, handler };
};
