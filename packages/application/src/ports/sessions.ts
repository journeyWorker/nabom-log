import type { AuthExpired, AuthRequired, LoginNotFound } from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface SessionUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

/** A login as the sign-in keeps it. Times are epoch milliseconds. */
export interface SessionRow {
  readonly id: string;
  readonly userAgent: string | undefined;
  readonly createdAt: number;
  /** When it was last renewed. */
  readonly lastUsedAt: number;
}

export interface SessionsShape {
  /**
   * The person a request's login names. No cookie is `AuthRequired`; a cookie whose session is gone is `AuthExpired`. A
   * login this read made last longer is told to `LoginRenewalSink`.
   */
  readonly resolve: (
    headers: Headers,
  ) => Effect.Effect<
    SessionUser & { readonly login: string },
    AuthRequired | AuthExpired | StoreFailed
  >;
  /** The logins of a person that have not ended by `now`. */
  readonly logins: (
    userId: string,
    now: number,
  ) => Effect.Effect<ReadonlyArray<SessionRow>, StoreFailed>;
  /**
   * Ends a login of a person and, in the same write, takes away the notification addresses of it and the ones that say no
   * login (`unboundDropped`: there was one of those). A login that is not the person's ends nothing.
   */
  readonly end: (
    userId: string,
    login: string,
  ) => Effect.Effect<{ readonly unboundDropped: boolean }, LoginNotFound | StoreFailed>;
  /** The profile of a person by id, for `whoami`. */
  readonly profile: (id: string) => Effect.Effect<SessionUser | undefined, StoreFailed>;
}

/** Needed by `account`: who the login is. The adapter over the sign-in library gives it. */
export class Sessions extends Context.Service<Sessions, SessionsShape>()(
  "@nabom/application/ports/sessions",
) {}
