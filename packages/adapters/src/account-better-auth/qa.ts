/**
 * The test accounts of the DEV Worker (docs/agents/qa.md): people who sign in with a password the Worker holds, through
 * better-auth's own email sign-in, so the session they get is a session like any other. Imported by
 * `apps/api/src/app-layer-qa.ts` and nowhere else: the production Worker (`main.ts`) does not reach this file
 * (arch rule `qa-only-at-qa-entry`, and `tools/test/qa-absent.test.ts` looks into the built bundles).
 */
import { betterAuth } from "better-auth";
import { type AuthConfig, authOptionsOf } from "./index.ts";

/** Every test account is an address of this domain: nothing else may join through the test sign-in. */
export const QA_DOMAIN = "qa.nabom.test";

/** The password of every test account. They hold fake data on a Worker that is not production; the point is that anyone testing can get in. */
const QA_PASSWORD = "qa-nabom-log-dev";

export const QA_PERSONAS = {
  ttottungi: {
    email: `qa-ttottungi@${QA_DOMAIN}`,
    name: "qa 또뚱이",
    about: "또뚱이 역: 독서 모임을 여는 사람의 3주치 기록이 있다(bun run dev:seed-qa)",
    operator: false,
  },
  journey: {
    email: `qa-journey@${QA_DOMAIN}`,
    name: "qa 승상",
    about: "승상 역: 운영자라서 초대 메뉴가 있다. 기록은 조금 있다",
    operator: true,
  },
  empty: {
    email: `qa-empty@${QA_DOMAIN}`,
    name: "qa 빈 계정",
    about: "아무 기록도 없는 처음 쓰는 사람",
    operator: false,
  },
} as const;

export type QaPersonaKey = keyof typeof QA_PERSONAS;

export const isQaPersona = (key: unknown): key is QaPersonaKey =>
  typeof key === "string" && Object.hasOwn(QA_PERSONAS, key);

/** The operator emails the DEV Worker adds to its own list: the test account of the operator. */
export const QA_OPERATOR_EMAILS: ReadonlyArray<string> = Object.values(QA_PERSONAS)
  .filter((persona) => persona.operator)
  .map((persona) => persona.email);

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

/**
 * The test sign-in over the same database, secret and cookie settings as the Worker's own better-auth, with the email
 * and password way switched on and an address of {@link QA_DOMAIN} the only one that may be made. The cookie it sets
 * is read by the Worker's own better-auth: same secret, same tables.
 */
export const makeQa = (config: AuthConfig) => {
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

  const userIdOf = async (email: string): Promise<string | undefined> =>
    (
      await db
        .prepare("SELECT id FROM auth_user WHERE email = ?")
        .bind(email)
        .first<{ id: string }>()
    )?.id;

  /** The account of the persona, made at the first time; always a verified email and (but for an operator) an invite, as a person of the app has. */
  const ensure = async (key: QaPersonaKey): Promise<void> => {
    const persona = QA_PERSONAS[key];
    if ((await userIdOf(persona.email)) === undefined)
      await auth.api.signUpEmail({
        body: { email: persona.email, name: persona.name, password: QA_PASSWORD },
      });
    // ambient-time: the dev Worker's own wall clock stamps its test accounts; no use case runs here
    const now = Date.now();
    const kept = await hashOf(QA_PASSWORD);
    await db.batch([
      // an account made before the fast hash keeps a scrypt one that nothing here can verify: it is rewritten once
      db
        .prepare(
          "UPDATE auth_account SET password = ? WHERE provider_id = 'credential' AND password NOT LIKE 'qa$%' AND user_id = (SELECT id FROM auth_user WHERE email = ?)",
        )
        .bind(kept, persona.email),
      db.prepare("UPDATE auth_user SET email_verified = 1 WHERE email = ?").bind(persona.email),
      ...(persona.operator
        ? []
        : [
            db
              .prepare(
                "INSERT OR IGNORE INTO invites (id, email, invited_by, created_at) VALUES (?, ?, 'qa', ?)",
              )
              .bind(`inv_${uuid7(now)}`, persona.email, now),
          ]),
    ]);
  };

  return {
    /** Signs the persona in (made first if it is new): the answer carries the session cookie. */
    login: async (key: QaPersonaKey, headers: Headers): Promise<Response> => {
      await ensure(key);
      const persona = QA_PERSONAS[key];
      return auth.api.signInEmail({
        body: { email: persona.email, password: QA_PASSWORD },
        headers,
        asResponse: true,
      });
    },
    /**
     * A new start for the persona: the account that was is let go (its address is changed, its sessions and its invite
     * are deleted), so the next sign-in makes an empty one. The journal only appends, so what the old account wrote stays
     * under its old id, which nobody signs in as.
     */
    reset: async (key: QaPersonaKey): Promise<void> => {
      const persona = QA_PERSONAS[key];
      const id = await userIdOf(persona.email);
      if (id === undefined) return;
      // ambient-time: the dev Worker's own wall clock names the retired address
      const retired = `${persona.email.replace(`@${QA_DOMAIN}`, "")}+retired-${Date.now()}@${QA_DOMAIN}`;
      await db.batch([
        db.prepare("DELETE FROM auth_session WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM invites WHERE email = ?").bind(persona.email),
        db.prepare("UPDATE auth_user SET email = ? WHERE id = ?").bind(retired, id),
      ]);
    },
  };
};
