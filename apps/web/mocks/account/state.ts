/** The state the mock keeps for the `account` plugin's access tokens. Types only: `types.ts` imports this. */
import type { TokenMode } from "@nabom/contract";

/**
 * A token as the server's store keeps it (`TokenRow`): how it begins, never its value and never a hash of it (the mock
 * checks no bearer, so it has nothing to compare a hash with). Times are epoch milliseconds.
 */
export interface TokenMockRow {
  id: string;
  name: string;
  mode: TokenMode;
  prefix: string;
  createdAt: number;
  expiresAt: number;
  /** The day (UTC) the token was last used on. */
  lastUsedOn?: string;
}

export interface AccountMock {
  tokens: TokenMockRow[];
}

export const emptyAccount = (): AccountMock => ({ tokens: [] });
