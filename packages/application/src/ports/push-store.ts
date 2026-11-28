import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { PushTarget } from "./push-sender.ts";

export interface PushRow extends PushTarget {
  readonly id: string;
}

export interface PushStoreShape {
  readonly list: (owner: string) => Effect.Effect<ReadonlyArray<PushRow>, StoreFailed>;
  /**
   * Keeps a device: the same endpoint is one line, so giving it again replaces its keys (and takes it from whoever had it:
   * a browser is one person's at a time). The row as kept: it keeps the id it first had.
   */
  readonly upsert: (
    owner: string,
    row: PushRow,
    now: number,
  ) => Effect.Effect<PushRow, StoreFailed>;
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
