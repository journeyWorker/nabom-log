import type { AuthExpired, AuthRequired } from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface SessionUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

export interface SessionsShape {
  /**
   * The person a request's login names. No cookie is `AuthRequired`; a cookie whose session is gone is `AuthExpired`. A
   * login this read made last longer is told to `LoginRenewalSink`.
   */
  readonly resolve: (
    headers: Headers,
  ) => Effect.Effect<SessionUser, AuthRequired | AuthExpired | StoreFailed>;
  /** The profile of a person by id, for `whoami`. */
  readonly profile: (id: string) => Effect.Effect<SessionUser | undefined, StoreFailed>;
}

/** Needed by `account`: who the login is. The adapter over the sign-in library gives it. */
export class Sessions extends Context.Service<Sessions, SessionsShape>()(
  "@nabom/application/ports/sessions",
) {}
