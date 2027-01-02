import { Schema } from "effect";
import { UUID_V7 } from "./ref.ts";

/**
 * The key a command carries (draft-ietf-httpapi-idempotency-key-header): a UUIDv7 made by whoever makes the command,
 * one per command and reused by every retry. The first 48 bits are the milliseconds it was made at.
 */
export const IdempotencyKey = Schema.String.check(Schema.isPattern(UUID_V7)).pipe(
  Schema.brand("IdempotencyKey"),
);
export type IdempotencyKey = typeof IdempotencyKey.Type;

/** The millisecond a UUIDv7 was made at: its first 48 bits. */
export const keyMillis = (key: string): number =>
  Number.parseInt(key.slice(0, 8) + key.slice(9, 13), 16);

/** Who calls. Roles and permissions are not here: an `Authorizer` decides them. `id` is the route a call acts on. */
export const Principal = Schema.Struct({
  id: Schema.String,
  /** The number of the access token the call came with: a call of a browser has none. Written to the journal beside what it changed. */
  token: Schema.optionalKey(Schema.String),
  /** The id of the login (the session) of a browser's call: a call with an access token has none. Not written to the journal. */
  login: Schema.optionalKey(Schema.String),
});
export type Principal = typeof Principal.Type;

/**
 * The first argument of every published port method. A command (a method that changes state) carries an
 * `idempotencyKey`; a read does not.
 */
export const Call = Schema.Struct({
  principal: Principal,
  requestId: Schema.String,
  idempotencyKey: Schema.optionalKey(IdempotencyKey),
});
export type Call = typeof Call.Type;
