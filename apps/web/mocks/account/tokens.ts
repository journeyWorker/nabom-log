/**
 * `tokens.list`, `tokens.create` and `tokens.delete` on the mock server, as `packages/application/src/account/tokens.ts`
 * does them: a value is `nbm_` and 256 random bits (base64url), a list shows its first twelve letters, a token lasts
 * ninety days and is `expiring` in the last seven, a person has at most five that are not past their day, and what is
 * kept of a value is its beginning. The value is in the answer of the make and nowhere else.
 */
import {
  AccountSpec,
  failureParts,
  parseQuery,
  TokenConflict,
  TokenNotFound,
  type AccessToken,
  type IssuedToken,
  type QueryRequest,
} from "@nabom/contract";
import { Result } from "effect";
import { todayOf } from "../../src/shared/lib/dates.ts";
import { listOf } from "../query.ts";
import { implement, type Implementation } from "../outcome.ts";
import { Failed } from "../schedule.ts";
import type { TokenMockRow } from "./state.ts";

export const TOKEN_PREFIX = "nbm_";
export const TOKEN_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
export const TOKEN_LIFETIME_MS = 90 * DAY_MS;
const EXPIRING_MS = 7 * DAY_MS;
/** The letters of a value shown in a list, after the `nbm_`. */
const SHOWN = 8;

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** A value nobody can guess: 256 random bits. */
export const newSecret = (): string =>
  `${TOKEN_PREFIX}${base64Url(crypto.getRandomValues(new Uint8Array(32)))}`;

export const prefixOf = (secret: string): string => secret.slice(0, TOKEN_PREFIX.length + SHOWN);

const dayOf = (at: number) => todayOf(new Date(at), "UTC");

export const viewOf = (row: TokenMockRow, now: number): AccessToken => ({
  id: row.id,
  name: row.name,
  mode: row.mode,
  prefix: row.prefix,
  createdOn: dayOf(row.createdAt),
  expiresOn: dayOf(row.expiresAt),
  ...(row.lastUsedOn === undefined ? {} : { lastUsedOn: row.lastUsedOn }),
  state:
    now >= row.expiresAt ? "expired" : now >= row.expiresAt - EXPIRING_MS ? "expiring" : "active",
});

const registry = AccountSpec.collections.tokens.query;
const tokenOps = AccountSpec.collections.tokens.operations;

const parsed = (input: QueryRequest) => {
  const result = parseQuery(registry, input);
  if (Result.isFailure(result)) throw new Failed(failureParts(result.failure));
  return result.success;
};

export const tokenImplementations: Readonly<Record<string, Implementation>> = {
  "tokens.list": implement(tokenOps.list, (state, input) => {
    const now = Date.now();
    const page = listOf(
      state.account.tokens,
      (row) => ({ id: row.id, createdOn: dayOf(row.createdAt) }),
      parsed(input),
    );
    return { data: { ...page, items: page.items.map((row) => viewOf(row, now)) } };
  }),
  "tokens.create": implement(tokenOps.create, (state, input) => {
    const now = Date.now();
    const live = state.account.tokens.filter((row) => row.expiresAt > now).length;
    if (state.account.tokens.some((row) => row.id === input.id) || live >= TOKEN_LIMIT)
      throw new Failed(
        failureParts(
          new TokenConflict({ message: "you already have five tokens, or the id is taken" }),
        ),
      );
    const secret = newSecret();
    const row: TokenMockRow = {
      id: input.id,
      name: input.name,
      mode: input.mode,
      prefix: prefixOf(secret),
      createdAt: now,
      expiresAt: now + TOKEN_LIFETIME_MS,
    };
    state.account.tokens.push(row);
    const issued: IssuedToken = { ...viewOf(row, now), secret };
    return { data: issued, scopes: [] };
  }),
  "tokens.delete": implement(tokenOps.delete, (state, input) => {
    if (!state.account.tokens.some((row) => row.id === input.id))
      throw new Failed(
        failureParts(new TokenNotFound({ message: `you have no token ${input.id}` })),
      );
    state.account.tokens = state.account.tokens.filter((row) => row.id !== input.id);
    return { data: { id: input.id }, scopes: [] };
  }),
};
