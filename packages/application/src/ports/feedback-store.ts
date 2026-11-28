import type { ParsedQuery } from "@nabom/contract";
import type { FeedbackContext, FeedbackKind } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect, Schema } from "effect";
import type { CommitErrors, CommitRequestKey } from "./commit-key.ts";

/**
 * How far a report is on its way to an issue: `received` (the server has it), `filed` (its issue is made) or `failed`
 * (the runner gave up for now; it is started again after a while).
 */
export type FeedbackRowState = "received" | "filed" | "failed";

/** A report as the store keeps it. Times are epoch milliseconds. */
export interface FeedbackRow {
  readonly owner: string;
  readonly id: string;
  readonly kind: FeedbackKind;
  readonly text: string;
  readonly context: FeedbackContext;
  readonly createdAt: number;
  /** The calendar day of the person's time zone the report was taken on: what the day's count is made of. */
  readonly day: string;
  readonly state: FeedbackRowState;
  readonly issueNumber: number | undefined;
  /** The state of the issue as it was last read: absent until the issue exists. */
  readonly issueState: "open" | "closed" | undefined;
  readonly checkedAt: number | undefined;
  /** Why the runner gave up last time. */
  readonly reason: string | undefined;
  readonly updatedAt: number;
}

/** The person already sent as many reports today as the server takes. */
export class FeedbackLimitReached extends Schema.TaggedError<FeedbackLimitReached>()(
  "FeedbackLimitReached",
  {},
) {}

export interface FeedbackStoreShape {
  /**
   * Keeps a new report under the command's key: the same key answers with the first answer, and an id the person already
   * has is that report, not a second one. Refused when the person already has `limit` reports of `row.day`.
   */
  readonly receive: (
    request: CommitRequestKey,
    row: FeedbackRow,
    limit: number,
  ) => Effect.Effect<FeedbackRow, CommitErrors | FeedbackLimitReached>;
  readonly get: (owner: string, id: string) => Effect.Effect<FeedbackRow | undefined, StoreFailed>;
  /** The person's reports in the order of the query, at most `count`. */
  readonly list: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<FeedbackRow>, StoreFailed>;
  /** Writes the row as it is now. */
  readonly save: (row: FeedbackRow) => Effect.Effect<void, StoreFailed>;
  /**
   * Reports that did not get to an issue and are not being worked on: `received` ones untouched since `receivedBefore`,
   * `failed` ones since `failedBefore`; oldest first, at most `limit`.
   */
  readonly stalled: (
    receivedBefore: number,
    failedBefore: number,
    limit: number,
  ) => Effect.Effect<ReadonlyArray<FeedbackRow>, StoreFailed>;
}

/** Needed by `app`: the reports people send. */
export class FeedbackStore extends Context.Service<FeedbackStore, FeedbackStoreShape>()(
  "@nabom/application/ports/feedback-store/FeedbackStore",
) {}
