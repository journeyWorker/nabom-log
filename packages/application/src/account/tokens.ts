import type { AccessToken, IssuedToken } from "@nabom/contract";
import { todayIn } from "@nabom/domain";
import { Effect } from "effect";
import { sha256Hex } from "../hash.ts";
import type { TokenRow } from "../ports/token-store.ts";

/** Every value of an access token begins with this, so that a leaked one is found by it. */
export const TOKEN_PREFIX = "nbm_";
/** A token lasts ninety days from the day it was made; using it does not extend it. */
export const TOKEN_DAYS = 90;
/** A person has at most this many tokens that are not past their day. */
export const TOKEN_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
export const TOKEN_LIFETIME_MS = TOKEN_DAYS * DAY_MS;
/** How long before its day a token is shown as `expiring`. */
const EXPIRING_MS = 7 * DAY_MS;
/** The letters of a value shown in a list. */
const SHOWN = 8;

const bytesToBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** A value nobody can guess: 256 random bits. */
export const newSecret = Effect.sync(
  () => `${TOKEN_PREFIX}${bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`,
);

/** What is stored of a value: its SHA-256. The value is not kept. */
export const hashOf = (secret: string) => sha256Hex(new TextEncoder().encode(secret));

export const prefixOf = (secret: string): string => secret.slice(0, TOKEN_PREFIX.length + SHOWN);

/** The value in an `Authorization: Bearer` header, if the request has one. */
export const bearerOf = (headers: Headers): string | undefined => {
  const header = headers.get("authorization");
  if (header === null) return undefined;
  const match = /^Bearer +(\S+)$/i.exec(header);
  return match?.[1];
};

export const viewOf = (row: TokenRow, now: number): AccessToken => ({
  id: row.id,
  name: row.name,
  mode: row.mode,
  prefix: row.prefix,
  createdOn: todayIn("UTC", row.createdAt),
  expiresOn: todayIn("UTC", row.expiresAt),
  ...(row.lastUsedOn === undefined ? {} : { lastUsedOn: row.lastUsedOn }),
  state:
    now >= row.expiresAt ? "expired" : now >= row.expiresAt - EXPIRING_MS ? "expiring" : "active",
});

export const issuedOf = (row: TokenRow, secret: string, now: number): IssuedToken => ({
  ...viewOf(row, now),
  secret,
});
