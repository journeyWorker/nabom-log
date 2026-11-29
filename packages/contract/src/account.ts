import { Day } from "@nabom/domain";
import { definePort, idSchema, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import {
  AccessDenied,
  InviteConflict,
  InviteNotFound,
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
 * The `account` plugin's port: who you are, and the invites that decide who may come in. Signing in is Google's and
 * better-auth's, under `/api/auth/*`, not an operation.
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
