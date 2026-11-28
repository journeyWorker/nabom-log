import type {
  InputInvalid,
  OperationExpired,
  OperationReused,
  StoreFailed,
  StoreUnavailable,
} from "@nabom/kernel";

/** What identifies one command to the store: whose it is, which operation, its key and its input. */
export interface CommitRequestKey {
  readonly owner: string;
  readonly method: string;
  readonly key: string;
  readonly input: unknown;
  /** The number of the access token the command came with: it is written to the journal as the actor. */
  readonly via?: string;
}

/** What the write path itself may refuse with, besides what the command decides. */
export type CommitErrors =
  | InputInvalid
  | OperationReused
  | OperationExpired
  | StoreUnavailable
  | StoreFailed;
