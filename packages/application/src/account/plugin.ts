import {
  AccessDenied,
  AccountSpec,
  AuthExpired,
  AuthRequired,
  encodeCursor,
  type Invite,
  LoginConflict,
  MemberDenied,
  parseQuery,
  type Scalar,
} from "@nabom/contract";
import { describeAgent, mayStay, normalizeEmail, todayIn } from "@nabom/domain";
import type { Call, Plugin } from "@nabom/kernel";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import { Account } from "../ports/account.ts";
import { AccountStore } from "../ports/account-store.ts";
import { Authenticator } from "../ports/authenticator.ts";
import { keyOf } from "../ports/key.ts";
import { OperatorPolicy } from "../ports/operator-emails.ts";
import { Sessions } from "../ports/sessions.ts";
import { TokenStore } from "../ports/token-store.ts";
import {
  bearerOf,
  hashOf,
  issuedOf,
  newSecret,
  prefixOf,
  TOKEN_LIFETIME,
  TOKEN_LIMIT,
  TOKEN_PREFIX,
  viewOf,
} from "./tokens.ts";

const registry = AccountSpec.collections["invites"].query;
const tokenRegistry = AccountSpec.collections["tokens"].query;
const loginRegistry = AccountSpec.collections["logins"].query;

const WHERE_TO_MAKE = "make a token in the settings of the app, signed in with Google";

/**
 * The `account` plugin: who a request is, and the invites. It provides the `Authenticator` the edge asks on every
 * request, and the port of `whoami` and the invites. Only an operator manages invites.
 */
export const account = (): Plugin<
  "account",
  Account | Authenticator,
  Sessions | AccountStore | OperatorPolicy | TokenStore
> => ({
  id: "account",
  ports: [{ spec: AccountSpec, tag: Account }],
  layer: Layer.effectContext(
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const store = yield* AccountStore;
      const operators = yield* OperatorPolicy;
      const tokens = yield* TokenStore;

      const authenticator = Authenticator.of({
        authenticate: Effect.fn("Authenticator.authenticate")(function* (headers) {
          const secret = bearerOf(headers);
          if (secret !== undefined) {
            if (!secret.startsWith(TOKEN_PREFIX))
              return yield* new AuthRequired({
                message: `this is not an access token of nabom-log: ${WHERE_TO_MAKE}`,
              });
            const row = yield* tokens.find(yield* hashOf(secret));
            if (row === undefined)
              return yield* new AuthRequired({
                message: `the token is not known or was revoked: ${WHERE_TO_MAKE}`,
              });
            const now = yield* Clock.currentTimeMillis;
            if (now >= row.expiresAt)
              return yield* new AuthExpired({ message: `the token has expired: ${WHERE_TO_MAKE}` });
            const owner = yield* sessions.profile(row.owner);
            if (owner === undefined)
              return yield* new AuthRequired({
                message: `the token names no one: ${WHERE_TO_MAKE}`,
              });
            const allowed = mayStay({
              invited: yield* store.isInvited(normalizeEmail(owner.email)),
              operator: yield* operators.isOperator(owner.email, owner.emailVerified),
            });
            if (!allowed)
              return yield* new MemberDenied({
                message: "this account has no invite: it was cancelled or never made",
              });
            // the day it was used is written once a day, not by every request
            const usedOn = todayIn("UTC", now);
            if (row.lastUsedOn !== usedOn) yield* tokens.touch(row.id, usedOn);
            // a token is never an operator's: what it reaches is its owner's own records
            return { id: owner.id, operator: false, token: { id: row.id, mode: row.mode } };
          }
          const user = yield* sessions.resolve(headers);
          const operator = yield* operators.isOperator(user.email, user.emailVerified);
          const invited = yield* store.isInvited(normalizeEmail(user.email));
          if (!mayStay({ invited, operator }))
            return yield* new MemberDenied({
              message: "this account has no invite: it was cancelled or never made",
            });
          return { id: user.id, operator, login: user.login };
        }),
      });

      /** Only an operator manages invites. The edge checks the audience; the rule is kept here as well. */
      const requireOperator = Effect.fn("Account.requireOperator")(function* (id: string) {
        const user = yield* sessions.profile(id);
        if (user === undefined || !(yield* operators.isOperator(user.email, user.emailVerified)))
          return yield* new AccessDenied({ message: "only an operator manages invites" });
      });

      /** Tokens are made and revoked by a person signed in: never by a token. */
      const requireLogin = (call: Call) =>
        call.principal.token === undefined
          ? Effect.void
          : Effect.fail(
              new AccessDenied({
                message: "a token cannot make or revoke tokens: sign in with Google in the app",
              }),
            );

      /** Logins are read and ended by a person signed in: the login that asks is the one that stays. */
      const loginOf = (call: Call) =>
        call.principal.login === undefined
          ? Effect.fail(
              new AccessDenied({
                message: "a token cannot see or end logins: sign in with Google in the app",
              }),
            )
          : Effect.succeed(call.principal.login);

      const service = Account.of({
        whoami: Effect.fn("Account.whoami")(function* (call) {
          const user = yield* sessions.profile(call.principal.id);
          if (user === undefined)
            return yield* new AuthRequired({ message: "this login names no one" });
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            // a token is never an operator's
            operator:
              call.principal.token === undefined &&
              (yield* operators.isOperator(user.email, user.emailVerified)),
          };
        }),
        "tokens.list": Effect.fn("Account.listTokens")(function* (call, input) {
          yield* Effect.fromResult(parseQuery(tokenRegistry, input));
          const now = yield* Clock.currentTimeMillis;
          const rows = yield* tokens.list(call.principal.id);
          return { items: rows.map((row) => viewOf(row, now)) };
        }),
        "tokens.create": Effect.fn("Account.createToken")(function* (call, input) {
          yield* requireLogin(call);
          const now = yield* Clock.currentTimeMillis;
          const secret = yield* newSecret;
          const row = {
            id: input.id,
            owner: call.principal.id,
            name: input.name.trim(),
            mode: input.mode,
            prefix: prefixOf(secret),
            createdAt: now,
            expiresAt: now + Duration.toMillis(TOKEN_LIFETIME),
          };
          yield* tokens.create(row, yield* hashOf(secret), TOKEN_LIMIT, now);
          return issuedOf(row, secret, now);
        }),
        "tokens.delete": Effect.fn("Account.deleteToken")(function* (call, input) {
          yield* requireLogin(call);
          yield* tokens.revoke(call.principal.id, input.id);
          return { id: input.id };
        }),
        "logins.list": Effect.fn("Account.listLogins")(function* (call, input) {
          const asking = yield* loginOf(call);
          yield* Effect.fromResult(parseQuery(loginRegistry, input));
          const now = yield* Clock.currentTimeMillis;
          const rows = yield* sessions.logins(call.principal.id, now);
          return {
            items: rows
              .map(({ userAgent, ...row }) => ({
                ...row,
                ...describeAgent(userAgent),
                current: row.id === asking,
              }))
              .toSorted(
                (a, b) => Number(b.current) - Number(a.current) || b.lastUsedAt - a.lastUsedAt,
              ),
          };
        }),
        "logins.delete": Effect.fn("Account.deleteLogin")(function* (call, input) {
          if (input.id === (yield* loginOf(call)))
            return yield* new LoginConflict({
              message: "this is the login you are using: sign out to end it",
            });
          const { unboundDropped } = yield* sessions.end(call.principal.id, input.id);
          return { id: input.id, unboundDropped };
        }),
        "invites.list": Effect.fn("Account.listInvites")(function* (call, input) {
          yield* requireOperator(call.principal.id);
          const parsed = yield* Effect.fromResult(parseQuery(registry, input));
          const rows = yield* store.list(parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.email), last.id];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "invites.create": Effect.fn("Account.createInvite")(function* (call, input) {
          yield* requireOperator(call.principal.id);
          const key = yield* keyOf(call);
          const invite: Invite = { id: input.id, email: normalizeEmail(input.email) };
          return yield* store.create(
            { owner: call.principal.id, method: "invites.create", key, input },
            invite,
          );
        }),
        "invites.delete": Effect.fn("Account.deleteInvite")(function* (call, input) {
          yield* requireOperator(call.principal.id);
          const key = yield* keyOf(call);
          return yield* store.remove(
            { owner: call.principal.id, method: "invites.delete", key, input },
            input.id,
          );
        }),
      });
      return Context.make(Account, service).pipe(Context.add(Authenticator, authenticator));
    }),
  ),
});
