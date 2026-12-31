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
import { Clock, Effect, Option, Schema, SchemaTransformation } from "effect";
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
const RunId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9-]{1,32}$/u)).pipe(
  Schema.decode(SchemaTransformation.toLowerCase()),
);
const Persona = Schema.Literals(QA_PERSONA_KEYS);

/** A body of the test routes: a member it does not declare is refused. */
const strict = <A>(schema: Schema.Decoder<A>) => {
  const decode = Schema.decodeUnknownOption(schema);
  return (input: unknown) => decode(input, { onExcessProperty: "error" });
};

const reserveInput = strict(
  Schema.Struct({
    runId: RunId,
    personas: Schema.Array(Persona).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(3),
      Schema.isUnique(),
    ),
  }),
);
const loginInput = strict(Schema.Struct({ runId: RunId, persona: Persona }));
// an empty struct takes any value but null and undefined; a record of no member takes `{}` alone
const joinInput = strict(Schema.Record(Schema.String, Schema.Never));
const finishInput = strict(Schema.Struct({ ready: Schema.Boolean }));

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
      const input = reserveInput(await bodyOf(request));
      if (Option.isNone(input)) return qaJson(400, { error: "QA_RUN_INVALID" });
      return (await qa.reserve(input.value.runId, input.value.personas))
        ? qaJson(201, { runId: input.value.runId })
        : qaJson(409, { error: "QA_RUN_EXISTS" });
    }
    const match = personaPath.exec(pathname);
    if (match !== null && (request.method === "POST" || request.method === "PATCH")) {
      const input = loginInput({ runId: match[1], persona: match[2] });
      if (Option.isNone(input)) return qaJson(400, { error: "QA_PERSONA_INVALID" });
      if (request.method === "POST") {
        if (Option.isNone(joinInput(await bodyOf(request))))
          return qaJson(400, { error: "QA_PERSONA_INVALID" });
        return qa.join(input.value.runId, input.value.persona, request.headers);
      }
      const result = finishInput(await bodyOf(request));
      if (Option.isNone(result)) return qaJson(400, { error: "QA_RESULT_INVALID" });
      return qa.finish(input.value.runId, input.value.persona, result.value.ready, request.headers);
    }
    if (pathname === "/api/qa/login" && request.method === "POST") {
      const input = loginInput(await bodyOf(request));
      return Option.isSome(input)
        ? qa.login(input.value.runId, input.value.persona, request.headers)
        : qaJson(400, { error: "QA_LOGIN_INVALID" });
    }
    const named = Number(request.headers.get(NOW_HEADER));
    return Number.isFinite(named) && named > 0
      ? asOf.run(named, () => web.handler(request))
      : web.handler(request);
  };
  return { ...web, handler };
};
