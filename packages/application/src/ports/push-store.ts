import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { PushTarget } from "./push-sender.ts";

export interface PushRow extends PushTarget {
  readonly id: string;
}

/** A device as it is kept: `login` is the login it was last given by; one kept before that was asked has none. */
export interface KeptPushRow extends PushRow {
  readonly login?: string;
}

export interface PushStoreShape {
  readonly list: (owner: string) => Effect.Effect<ReadonlyArray<KeptPushRow>, StoreFailed>;
  /**
   * Keeps a device for a login: the same endpoint is one line, so giving it again replaces its keys and login (and takes it
   * from whoever had it: a browser is one person's at a time). The row as kept: it keeps the id it first had. When the login
   * is no longer the person's, in the same statement, nothing is written and there is no row.
   */
  readonly upsert: (
    owner: string,
    row: PushRow,
    login: string,
    now: number,
  ) => Effect.Effect<PushRow | undefined, StoreFailed>;
  readonly remove: (owner: string, id: string) => Effect.Effect<void, StoreFailed>;
  /** Takes away a line the push service said is dead. */
  readonly drop: (owner: string, id: string) => Effect.Effect<void, StoreFailed>;
  /** The people with at least one device that takes notifications. */
  readonly owners: Effect.Effect<ReadonlyArray<string>, StoreFailed>;
}

/** Needed by `weather`: the devices that take notifications. */
export class PushStore extends Context.Service<PushStore, PushStoreShape>()(
  "@nabom/application/ports/push-store/PushStore",
) {}

/** The public key a device subscribes with; none when this deployment has no key pair. */
export class PushPublicKey extends Context.Service<
  PushPublicKey,
  { readonly key: string | undefined }
>()("@nabom/application/ports/push-store/PushPublicKey") {}
