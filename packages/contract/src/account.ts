import { Day, LOGIN_BROWSERS, LOGIN_DEVICES } from "@nabom/domain";
import { definePort, idSchema, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import {
  AccessDenied,
  InviteConflict,
  InviteNotFound,
  LoginConflict,
  LoginNotFound,
  TokenConflict,
  TokenNotFound,
} from "./errors.ts";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS, KEY_ERRORS } from "./operation-errors.ts";

/** Who is asking: the person's id, what to call them, and whether they may manage invites. */
export const Whoami = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** The address the person signed in with: the app puts it on the person in its analytics, never on an event. Absent from what a device kept before it was asked for. */
  email: Schema.optionalKey(Schema.String),
  operator: Schema.Boolean,
});
export type Whoami = typeof Whoami.Type;

export const InviteId = idSchema("inv");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const Email = Schema.String.check(Schema.isPattern(EMAIL), Schema.isMaxLength(254));

export const Invite = Schema.Struct({ id: InviteId, email: Email });
export type Invite = typeof Invite.Type;

export const NewInvite = Schema.Struct({ id: InviteId, email: Email });
export type NewInvite = typeof NewInvite.Type;

export const InviteRef = Schema.Struct({ id: InviteId });
export type InviteRef = typeof InviteRef.Type;

export const TokenId = idSchema("tok");
export const TokenName = Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(20));
export const TokenMode = Schema.Literals(["read", "write"]);
export type TokenMode = typeof TokenMode.Type;

/** What a token shows in a list: never its value, only how it begins. */
export const AccessToken = Schema.Struct({
  id: TokenId,
  name: TokenName,
  mode: TokenMode,
  prefix: Schema.String,
  createdOn: Day,
  expiresOn: Day,
  lastUsedOn: Schema.optionalKey(Day),
  /** `expiring` is the last seven days, `expired` is past the day: a token that is expired is refused. */
  state: Schema.Literals(["active", "expiring", "expired"]),
});
export type AccessToken = typeof AccessToken.Type;

export const NewToken = Schema.Struct({ id: TokenId, name: TokenName, mode: TokenMode });
export type NewToken = typeof NewToken.Type;

/** The token a person has just made: its value is here, once, and nowhere after. */
export const IssuedToken = Schema.Struct({ ...AccessToken.fields, secret: Schema.String });
export type IssuedToken = typeof IssuedToken.Type;

export const TokenRef = Schema.Struct({ id: TokenId });
export type TokenRef = typeof TokenRef.Type;

/** The sign-in library makes a session's id, so it is not an `idSchema`. It is not the cookie's token: knowing it signs no one in. */
export const LoginId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9]{1,64}$/));

/** One browser signed in as you. Neither its address nor its user agent is answered, only what was picked from the latter. */
export const Login = Schema.Struct({
  id: LoginId,
  device: Schema.Literals(LOGIN_DEVICES),
  /** Absent when the user agent names no browser this app knows. */
  browser: Schema.optionalKey(Schema.Literals(LOGIN_BROWSERS)),
  /** The login that is asking: it ends by signing out, not here. */
  current: Schema.Boolean,
  /** Epoch milliseconds of the sign-in. */
  createdAt: Schema.Int,
  /** Epoch milliseconds the login was last renewed at: up to an hour behind its last use. */
  lastUsedAt: Schema.Int,
});
export type Login = typeof Login.Type;

export const LoginRef = Schema.Struct({ id: LoginId });
export type LoginRef = typeof LoginRef.Type;

export const EndedLogin = Schema.Struct({
  id: LoginId,
  /** Notification addresses that say no login were taken away with it: another device of yours may have to open the app again. */
  unboundDropped: Schema.Boolean,
});
export type EndedLogin = typeof EndedLogin.Type;

const person = {
  audience: ["member"],
  surfaces: ["http"],
  completion: "now",
  schemaVersion: "1.0",
} as const;

const operator = {
  audience: ["operator"],
  surfaces: ["http"],
  completion: "now",
  schemaVersion: "1.0",
} as const;

/**
 * The `account` plugin's port: who you are, your access tokens and logins, and the invites that decide who may come in.
 * Signing in is Google's and better-auth's, under `/api/auth/*`, not an operation.
 */
export const AccountSpec = definePort("account/Account", {
  version: 1,
  stability: "alpha",
  suite: "account/Account@1",
  collections: {
    tokens: {
      id: TokenId,
      item: AccessToken,
      query: { where: {}, sort: ["createdOn"], include: [], maxLimit: 20 },
      operations: {
        list: {
          ...person,
          effect: "read",
          summary: "List your access tokens: their names, modes and days, never their values",
          errors: [...AUTH_ERRORS, AccessDenied, QueryInvalid, StoreFailed],
          idempotency: "none",
          key: "none",
          examples: [],
        },
        create: {
          ...person,
          effect: "write",
          summary:
            "Make an access token for the CLI or an MCP client: its value is shown once, here, and a browser login is needed",
          input: NewToken,
          output: IssuedToken,
          errors: [...AUTH_ERRORS, InputInvalid, AccessDenied, TokenConflict, StoreFailed],
          idempotency: "none",
          key: "none",
          examples: [],
        },
        delete: {
          ...person,
          effect: "destructive",
          summary: "Revoke an access token: it is refused from the next request on",
          input: TokenRef,
          output: TokenRef,
          errors: [...AUTH_ERRORS, AccessDenied, TokenNotFound, StoreFailed],
          idempotency: "none",
          key: "none",
          examples: [],
        },
      },
    },
    logins: {
      id: LoginId,
      item: Login,
      query: { where: {}, sort: ["lastUsedAt"], include: [], maxLimit: 100 },
      operations: {
        list: {
          ...person,
          effect: "read",
          summary:
            "The browsers signed in as you: the one asking first, then the ones used last; a browser login is needed",
          errors: [...AUTH_ERRORS, AccessDenied, QueryInvalid, StoreFailed],
          idempotency: "none",
          key: "none",
          examples: [],
        },
        delete: {
          ...person,
          effect: "destructive",
          summary:
            "Log another of your logins out: it is refused from its next request on and its notifications stop",
          input: LoginRef,
          output: EndedLogin,
          errors: [...AUTH_ERRORS, AccessDenied, LoginNotFound, LoginConflict, StoreFailed],
          idempotency: "none",
          key: "none",
          examples: [],
        },
      },
    },
    invites: {
      id: InviteId,
      item: Invite,
      query: {
        where: { email: { type: "string", operators: ["$eq", "$contains", "$startsWith"] } },
        sort: ["email"],
        include: [],
        maxLimit: 100,
      },
      operations: {
        list: {
          ...operator,
          effect: "read",
          summary: "List the invites",
          errors: [...AUTH_ERRORS, AccessDenied, QueryInvalid, StoreFailed],
          idempotency: "none",
          key: "none",
          surfaces: ["http", "cli"],
          examples: ["nabom invite list --json"],
        },
        create: {
          ...operator,
          effect: "write",
          summary: "Invite an email: it can sign in from the next sign-in on",
          input: NewInvite,
          output: Invite,
          errors: [
            ...AUTH_ERRORS,
            ...KEY_ERRORS,
            AccessDenied,
            InviteConflict,
            InviteNotFound,
            StoreFailed,
          ],
          idempotency: "replay-safe",
          key: "required",
          examples: [],
        },
        delete: {
          ...operator,
          effect: "destructive",
          summary: "Cancel an invite: that person is refused from their next request on",
          input: InviteRef,
          output: InviteRef,
          errors: [
            ...AUTH_ERRORS,
            ...KEY_ERRORS,
            AccessDenied,
            InviteConflict,
            InviteNotFound,
            StoreFailed,
          ],
          idempotency: "replay-safe",
          key: "required",
          examples: [],
        },
      },
    },
  },
  operations: {
    whoami: {
      effect: "read",
      summary: "Show who you are",
      output: Whoami,
      schemaVersion: "1.0",
      errors: [...AUTH_ERRORS, StoreFailed],
      idempotency: "none",
      key: "none",
      completion: "now",
      audience: ["member"],
      surfaces: ["http", "cli", "mcp"],
      examples: ["nabom whoami --json"],
    },
  },
});
