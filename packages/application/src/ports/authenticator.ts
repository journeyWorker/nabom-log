import type { AuthExpired, AuthRequired, MemberDenied } from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

/** Who a request is, once it is known to be a person of the app. */
export interface Authenticated {
  readonly id: string;
  readonly operator: boolean;
  /** The id of the browser's login; a request with an access token has none. */
  readonly login?: string;
  /** Set when the request came with an access token, not a browser login. */
  readonly token?: { readonly id: string; readonly mode: "read" | "write" };
}

export interface AuthenticatorShape {
  /**
   * Reads the login of a request (its cookie, or the token of its `Authorization` header) and judges it on every request: no login is `AuthRequired`, a login or a token that
   * ended is `AuthExpired`, an account with no invite (cancelled, or never made) is `MemberDenied`.
   */
  readonly authenticate: (
    headers: Headers,
  ) => Effect.Effect<Authenticated, AuthRequired | AuthExpired | MemberDenied | StoreFailed>;
}

/** Provided by the `account` plugin; the HTTP edge asks it before it runs an operation of a person. */
export class Authenticator extends Context.Service<Authenticator, AuthenticatorShape>()(
  "@nabom/application/ports/authenticator",
) {}
