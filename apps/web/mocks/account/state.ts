/** The state the mock keeps for the `account` plugin's access tokens and logins. */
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

/** A login as the sign-in keeps it. Times are epoch milliseconds. */
export interface LoginMockRow {
  id: string;
  userAgent: string;
  createdAt: number;
  lastUsedAt: number;
}

/** The login every request of the mock comes with: who asks is always this browser. */
export const CURRENT_LOGIN = "mockLoginOfThisBrowser";

export interface AccountMock {
  tokens: TokenMockRow[];
  logins: LoginMockRow[];
}

/** An account with nothing in it is still signed in here. */
export const emptyAccount = (): AccountMock => {
  const now = Date.now();
  return {
    tokens: [],
    logins: [
      { id: CURRENT_LOGIN, userAgent: navigator.userAgent, createdAt: now, lastUsedAt: now },
    ],
  };
};
