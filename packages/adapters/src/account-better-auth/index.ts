import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { LoginRenewalSink, Sessions } from "@nabom/application";
import { AuthExpired, AuthRequired, LoginNotFound } from "@nabom/contract";
import { StoreFailed } from "@nabom/kernel";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { and, defineRelations, eq, gt, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Duration, Effect, Layer } from "effect";
import { authAccount, authSession, authUser, authVerification } from "./schema.ts";

export interface AuthConfig {
  readonly db: D1Database;
  /** The origin the people use: Google's callback and the cookies are bound to it. */
  readonly baseURL: string;
  readonly secret: string;
  readonly google: { readonly clientId: string; readonly clientSecret: string };
  /** Other origins that may start a sign-in (the local web dev server). */
  readonly trustedOrigins: ReadonlyArray<string>;
  /**
   * Whether this email may become a person of the app now: verified, and invited or an operator. The composition root
   * gives it; it runs the `account` plugin's query, so this adapter never reads the invites.
   */
  readonly mayJoin: (email: string, verified: boolean) => Promise<boolean>;
}

/**
 * What better-auth's drizzle adapter needs to read a row with the row it belongs to in one statement (its `joins` option):
 * the tables under the model names it uses and the relations it joins by. Without them a session is two reads, and a
 * relation that is missing is not slower but an error. better-auth joins exactly these (`internal-adapter` of 1.7, every
 * `join:` of it): a session with its `user`, an account with its `user` (who owns the Google account that came back), and
 * a user with its `account`s. `verification` is never joined. A new better-auth version is read for its joins again.
 */
const authRelations = defineRelations(
  { user: authUser, session: authSession, account: authAccount },
  (r) => ({
    session: { user: r.one.user({ from: r.session.userId, to: r.user.id }) },
    // read with the account that came back from Google: whose it is (`findAccountOwnerByKey`)
    account: { user: r.one.user({ from: r.account.userId, to: r.user.id }) },
    // read with a user by sign-in by password and by linking an account; better-auth names it by the model, plural
    user: { accounts: r.many.account({ from: r.user.id, to: r.account.userId }) },
  }),
);

const SESSION_LIFETIME = Duration.days(30);
const RENEW_AFTER = Duration.hours(1);

/**
 * better-auth over the `auth_*` tables of the same D1 (ADR 0009). Google is the only way in. A session lasts thirty days
 * and is renewed when it is used after an hour. There is no cookie cache: the session is read on every request, so a
 * cancelled invite ends the next request.
 */
export const authOptionsOf = (config: AuthConfig) =>
  ({
    baseURL: config.baseURL,
    secret: config.secret,
    trustedOrigins: [...config.trustedOrigins],
    database: drizzleAdapter(drizzle(config.db, { relations: authRelations }), {
      provider: "sqlite",
      schema: {
        user: authUser,
        session: authSession,
        account: authAccount,
        verification: authVerification,
      },
    }),
    socialProviders: {
      google: {
        clientId: config.google.clientId,
        clientSecret: config.google.clientSecret,
      },
    },
    session: {
      expiresIn: Duration.toSeconds(SESSION_LIFETIME),
      updateAge: Duration.toSeconds(RENEW_AFTER),
    },
    advanced: {
      useSecureCookies: config.baseURL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      database: { joins: true },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const allowed = await config.mayJoin(user.email, user.emailVerified === true);
            return allowed ? { data: user } : false;
          },
        },
      },
    },
  }) satisfies BetterAuthOptions;

export const makeAuth = (config: AuthConfig) => betterAuth(authOptionsOf(config));

export type Auth = ReturnType<typeof makeAuth>;

/** The cookie better-auth names `session_token` (with a prefix on https): its presence means the request had a login. */
const hasSessionCookie = (headers: Headers): boolean =>
  (headers.get("cookie") ?? "").includes("session_token=");

/** One login of one person: the two are one condition, so another person's id is no login. */
const sessionOf = (userId: string, login: string) =>
  and(eq(authSession.id, login), eq(authSession.userId, userId));

/**
 * The condition that a login is still the person's, for another adapter's statement to hold itself to: its row is there
 * from the sign-in until it is ended. A login that only ran out of days keeps its row until it is next presented.
 */
export const loginHeld = (userId: string, login: string): SQL =>
  sql`exists (select 1 from ${authSession} where ${sessionOf(userId, login)})`;

/**
 * `account/Sessions` over better-auth: who a login is, the logins of a person and the end of one, and the profile of a
 * person by id. `removalOf` is the statement that takes away what another adapter keeps for a login, made by that adapter.
 */
export const SessionsBetterAuth = (
  auth: Auth,
  db: D1Database,
  removalOf: (userId: string, login: string) => D1PreparedStatement,
): Layer.Layer<Sessions> => {
  const users = drizzle(db);
  return Layer.succeed(
    Sessions,
    Sessions.of({
      resolve: Effect.fn("SessionsBetterAuth.resolve")(function* (headers) {
        const { response: found, headers: answered } = yield* Effect.tryPromise({
          try: () => auth.api.getSession({ headers, returnHeaders: true }),
          // failure-policy: a failed session read is the store failing: retryable, and the cause is in the message
          catch: (cause) => new StoreFailed({ message: `read the session: ${String(cause)}` }),
        });
        if (found === null)
          return yield* hasSessionCookie(headers)
            ? new AuthExpired({ message: "the login ended: sign in again" })
            : new AuthRequired({ message: "sign in with Google" });
        // a session read an hour after its last renewal is renewed, and the library answers with the cookie for thirty more
        // days. Only here: with no session it answers with a cookie that clears, which a late answer would do to a newer login
        const renewed = answered.getSetCookie();
        if (renewed.length > 0) (yield* LoginRenewalSink).record(renewed);
        return {
          id: found.user.id,
          name: found.user.name,
          email: found.user.email,
          emailVerified: found.user.emailVerified,
          login: found.session.id,
        };
      }),
      logins: Effect.fn("SessionsBetterAuth.logins")(function* (userId, now) {
        const rows = yield* Effect.tryPromise({
          try: () =>
            users
              .select({
                id: authSession.id,
                userAgent: authSession.userAgent,
                createdAt: authSession.createdAt,
                updatedAt: authSession.updatedAt,
              })
              .from(authSession)
              .where(and(eq(authSession.userId, userId), gt(authSession.expiresAt, new Date(now)))),
          // failure-policy: a failed read is the store failing, with the cause in the message
          catch: (cause) => new StoreFailed({ message: `list the logins: ${String(cause)}` }),
        });
        return rows.map((row) => ({
          id: row.id,
          userAgent: row.userAgent ?? undefined,
          createdAt: row.createdAt.getTime(),
          lastUsedAt: row.updatedAt.getTime(),
        }));
      }),
      end: Effect.fn("SessionsBetterAuth.end")(function* (userId, login) {
        const found = yield* Effect.tryPromise({
          try: () =>
            users
              .select({ id: authSession.id })
              .from(authSession)
              .where(sessionOf(userId, login))
              .limit(1),
          // failure-policy: a failed read is the store failing, with the cause in the message
          catch: (cause) => new StoreFailed({ message: `read the login: ${String(cause)}` }),
        });
        if (found.length === 0) return yield* new LoginNotFound({ message: `no login ${login}` });
        // one transaction: a login never ends with its notifications left, nor the other way round
        const [removed] = yield* Effect.tryPromise({
          try: () =>
            db.batch<{ login: string | null }>([
              removalOf(userId, login),
              db
                .prepare("DELETE FROM auth_session WHERE id = ? AND user_id = ?")
                .bind(login, userId),
            ]),
          // failure-policy: a failed batch wrote nothing: the store failing, and the same request ends the login later
          catch: (cause) => new StoreFailed({ message: `end the login: ${String(cause)}` }),
        });
        return { unboundDropped: removed?.results.some((row) => row.login === null) === true };
      }),
      profile: Effect.fn("SessionsBetterAuth.profile")(function* (id) {
        const rows = yield* Effect.tryPromise({
          try: () => users.select().from(authUser).where(eq(authUser.id, id)).limit(1),
          // failure-policy: a failed read is the store failing, with the cause in the message
          catch: (cause) => new StoreFailed({ message: `read the profile: ${String(cause)}` }),
        });
        const user = rows[0];
        return user === undefined
          ? undefined
          : { id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified };
      }),
    }),
  );
};
