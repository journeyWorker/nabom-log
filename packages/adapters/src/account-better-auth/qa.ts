/**
 * The test accounts of the DEV Worker (docs/agents/qa.md): people who sign in with a password the Worker holds, through
 * better-auth's own email sign-in, so the session they get is a session like any other. Imported by
 * `apps/api/src/app-layer-qa.ts` and nowhere else: the production Worker (`main.ts`) does not reach this file
 * (arch rule `qa-only-at-qa-entry`, and `tools/test/qa-absent.test.ts` looks into the built bundles).
 */
import { betterAuth } from "better-auth";
import { type AuthConfig, authOptionsOf } from "./index.ts";
import { qaRuns } from "./qa-runs.ts";

/** Every test account is an address of this domain: nothing else may join through the test sign-in. */
export const QA_DOMAIN = "qa.nabom.test";

/** The password of every test account. They hold fake data on a Worker that is not production; the point is that anyone testing can get in. */
const QA_PASSWORD = "qa-nabom-log-dev";

export const QA_PERSONA_KEYS = ["ttottungi", "journey", "empty"] as const;
type QaPersonaKey = (typeof QA_PERSONA_KEYS)[number];
const NAMES = { ttottungi: "qa 또뚱이", journey: "qa 승상", empty: "qa 빈 계정" } satisfies Record<
  QaPersonaKey,
  string
>;

const emailOf = (runId: string, persona: QaPersonaKey): string =>
  `qa-${persona}+${runId}@${QA_DOMAIN}`;

export const qaJson = (status: number, value: unknown, session?: Response): Response => {
  const headers = new Headers({ "cache-control": "no-store" });
  for (const cookie of session?.headers.getSetCookie() ?? []) headers.append("set-cookie", cookie);
  return Response.json(value, { status, headers });
};

const uuid7 = (at: number): string => {
  const time = at.toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

/**
 * The password of a test account is kept as a salted SHA-256, not as better-auth's scrypt: scrypt in the Workers runtime is
 * pure JS and costs more CPU than the free plan allows ("Worker exceeded CPU time limit", 503 at the sign-in). The test
 * accounts hold fake data and a password that is public (above), so a fast hash loses nothing; the product's own
 * better-auth (`main.ts`) is not touched and has no password sign-in at all.
 */
const HASH_PREFIX = "qa$";

const hex = (bytes: ArrayBuffer): string =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

const digestOf = async (salt: string, password: string): Promise<string> =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`)));

const hashOf = async (password: string): Promise<string> => {
  const salt = crypto.randomUUID();
  return `${HASH_PREFIX}${salt}$${await digestOf(salt, password)}`;
};

const verifyHash = async ({ hash, password }: { hash: string; password: string }) => {
  const [salt, digest] = hash.startsWith(HASH_PREFIX)
    ? hash.slice(HASH_PREFIX.length).split("$")
    : [];
  return salt !== undefined && digest !== undefined && (await digestOf(salt, password)) === digest;
};

type AuthFailure = {
  readonly operation: "registration" | "sign-in" | "seed-session";
  readonly error: "QA_REGISTRATION_FAILED" | "QA_SIGN_IN_FAILED";
  readonly reason: "auth-response" | "missing-session";
  readonly upstreamStatus?: number;
  readonly upstreamCode?: string;
};

/**
 * The test sign-in over the same database, secret and cookie settings as the Worker's own better-auth, with the email
 * and password way switched on and an address of {@link QA_DOMAIN} the only one that may be made. The cookie it sets
 * is read by the Worker's own better-auth: same secret, same tables.
 */
export const makeQa = (config: AuthConfig, reportFailure: (failure: AuthFailure) => void) => {
  const auth = betterAuth({
    ...authOptionsOf({
      ...config,
      mayJoin: (email) => Promise.resolve(email.toLowerCase().endsWith(`@${QA_DOMAIN}`)),
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      password: { hash: hashOf, verify: verifyHash },
    },
  });
  const { db } = config;
  const runs = qaRuns(db);

  const signIn = (email: string, headers: Headers) =>
    auth.api.signInEmail({
      body: { email, password: QA_PASSWORD },
      headers,
      asResponse: true,
    });

  const rejected = async (operation: AuthFailure["operation"], upstream?: Response) => {
    const error = operation === "registration" ? "QA_REGISTRATION_FAILED" : "QA_SIGN_IN_FAILED";
    if (upstream === undefined) {
      reportFailure({ operation, error, reason: "missing-session" });
    } else {
      // failure-policy: record the upstream status even when Better Auth does not return a structured code.
      const body = await upstream.json<{ code?: unknown }>().catch(() => undefined);
      const code = body?.code;
      reportFailure({
        operation,
        error,
        reason: "auth-response",
        upstreamStatus: upstream.status,
        ...(typeof code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/u.test(code)
          ? { upstreamCode: code }
          : {}),
      });
    }
    return qaJson(502, { error });
  };

  return {
    reserve: runs.reserve,
    hasOperator: async (email: string): Promise<boolean> =>
      email.startsWith("qa-journey+") &&
      email.endsWith(`@${QA_DOMAIN}`) &&
      (await runs.hasOperator(email)),
    join: async (runId: string, persona: QaPersonaKey, headers: Headers): Promise<Response> => {
      if (!(await runs.claim(runId, persona))) {
        const state = await runs.stateOf(runId, persona);
        if (state === undefined) return qaJson(404, { error: "QA_PERSONA_NOT_FOUND" });
        if (state === null) return qaJson(404, { error: "QA_PERSONA_NOT_SELECTED" });
        return qaJson(409, { error: "QA_PERSONA_ALREADY_STARTED" });
      }
      const email = emailOf(runId, persona);
      let joined = false;
      try {
        const signup = await auth.api.signUpEmail({
          body: { email, name: NAMES[persona], password: QA_PASSWORD },
          headers,
          asResponse: true,
        });
        if (!signup.ok) return rejected("registration", signup);

        const writes = [
          db.prepare("UPDATE auth_user SET email_verified = 1 WHERE email = ?").bind(email),
        ];
        if (persona !== "journey") {
          // ambient-time: the dev Worker's wall clock stamps new QA invitations
          const now = Date.now();
          writes.push(
            db
              .prepare(
                "INSERT INTO invites (id, email, invited_by, created_at) VALUES (?, ?, 'qa', ?) ON CONFLICT (email) DO NOTHING",
              )
              .bind(`inv_${uuid7(now)}`, email, now),
          );
        }
        await db.batch(writes);

        const signedIn = await signIn(email, headers);
        if (!signedIn.ok) return rejected("sign-in", signedIn);
        const sessionHeaders = new Headers(headers);
        sessionHeaders.set(
          "cookie",
          signedIn.headers
            .getSetCookie()
            .map((line) => line.split(";")[0])
            .join("; "),
        );
        const session = await auth.api.getSession({ headers: sessionHeaders });
        if (session === null) return rejected("seed-session");
        await runs.joined(runId, persona, session.user.id, session.session.id);
        joined = true;
        return qaJson(201, { runId, email }, signedIn);
      } finally {
        if (!joined) await runs.joinFailed(runId, persona);
      }
    },
    finish: async (
      runId: string,
      persona: QaPersonaKey,
      ready: boolean,
      headers: Headers,
    ): Promise<Response> => {
      const session = await auth.api.getSession({ headers });
      if (session?.user.email !== emailOf(runId, persona))
        return qaJson(403, { error: "QA_SEED_SESSION_REQUIRED" });
      return (await runs.finish(runId, persona, session.session.id, ready))
        ? new Response(null, { status: 204 })
        : qaJson(409, { error: "QA_SEED_NOT_IN_PROGRESS" });
    },
    login: async (runId: string, persona: QaPersonaKey, headers: Headers): Promise<Response> => {
      const state = await runs.stateOf(runId, persona);
      if (state === undefined) return qaJson(404, { error: "QA_PERSONA_NOT_FOUND" });
      if (state === null) return qaJson(404, { error: "QA_PERSONA_NOT_SELECTED" });
      if (state === "failed") return qaJson(409, { error: "QA_PERSONA_FAILED" });
      if (state !== "ready") return qaJson(409, { error: "QA_PERSONA_NOT_READY" });
      const signedIn = await signIn(emailOf(runId, persona), headers);
      return signedIn.ok ? qaJson(200, { ok: true }, signedIn) : rejected("sign-in", signedIn);
    },
  };
};
