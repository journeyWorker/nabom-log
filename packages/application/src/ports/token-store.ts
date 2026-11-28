import type { TokenConflict, TokenMode, TokenNotFound } from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

/** A token as the store keeps it: the hash of its value, never the value. Times are epoch milliseconds. */
export interface TokenRow {
  readonly id: string;
  readonly owner: string;
  readonly name: string;
  readonly mode: TokenMode;
  /** How the value begins: all a list shows of it. */
  readonly prefix: string;
  readonly createdAt: number;
  readonly expiresAt: number;
  /** The day (UTC) the token was last used on. */
  readonly lastUsedOn?: string;
}

export interface TokenStoreShape {
  /** The token whose value hashes to `hash`: none if it was never made or it was revoked. */
  readonly find: (hash: string) => Effect.Effect<TokenRow | undefined, StoreFailed>;
  /** Notes the day a token was used on; the same day again writes nothing. */
  readonly touch: (id: string, day: string) => Effect.Effect<void, StoreFailed>;
  readonly list: (owner: string) => Effect.Effect<ReadonlyArray<TokenRow>, StoreFailed>;
  /**
   * Keeps a new token: refused when the id is taken or when the person already has `limit` tokens that are not past
   * their day at `now`.
   */
  readonly create: (
    row: TokenRow,
    hash: string,
    limit: number,
    now: number,
  ) => Effect.Effect<void, TokenConflict | StoreFailed>;
  /** Takes a token away: the next request with its value is refused. */
  readonly revoke: (owner: string, id: string) => Effect.Effect<void, TokenNotFound | StoreFailed>;
}

/** Needed by `account`: the SQL facade of the access tokens. */
export class TokenStore extends Context.Service<TokenStore, TokenStoreShape>()(
  "@nabom/application/ports/token-store/TokenStore",
) {}
