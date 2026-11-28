import type { Invite, InviteConflict, InviteNotFound, ParsedQuery } from "@nabom/contract";
import type { CommitRequestKey } from "./commit-key.ts";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { CommitErrors } from "./commit-key.ts";

export interface AccountStoreShape {
  readonly isInvited: (email: string) => Effect.Effect<boolean, StoreFailed>;
  readonly list: (
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<Invite>, StoreFailed>;
  /** One command: the key makes it happen once. The email is stored lower-cased. */
  readonly create: (
    request: CommitRequestKey,
    invite: Invite,
  ) => Effect.Effect<Invite, CommitErrors | InviteConflict>;
  readonly remove: (
    request: CommitRequestKey,
    id: string,
  ) => Effect.Effect<{ readonly id: string }, CommitErrors | InviteNotFound>;
}

/** Needed by `account`: the SQL facade of the invites. */
export class AccountStore extends Context.Service<AccountStore, AccountStoreShape>()(
  "@nabom/application/ports/account-store/AccountStore",
) {}
