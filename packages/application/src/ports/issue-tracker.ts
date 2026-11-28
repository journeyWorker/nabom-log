import { Context, type Effect, Schema } from "effect";

/**
 * The issue tracker did not do what was asked: `unreachable` (it did not answer, or said to wait) or `refused` (it
 * answered that this server may not do it: the credentials or the repository are wrong). Nothing here says what a
 * report held.
 */
export class IssueTrackerFailed extends Schema.TaggedError<IssueTrackerFailed>()(
  "IssueTrackerFailed",
  { message: Schema.String, reason: Schema.Literals(["unreachable", "refused"]) },
) {}

export interface NewIssue {
  readonly title: string;
  readonly body: string;
  readonly labels: ReadonlyArray<string>;
}

export interface IssueTrackerShape {
  /** False when this deployment has no credentials for the tracker: nothing can be filed, and the server says so. */
  readonly configured: boolean;
  /**
   * Gets what the next calls need (a token of the App's installation) and keeps it in memory for the hour it lasts. Nothing
   * is returned: a secret never leaves the tracker. A step that follows finds it, or gets it again.
   */
  readonly authorize: Effect.Effect<void, IssueTrackerFailed>;
  /** The number of the issue whose body holds `marker`, made at or after `since` (epoch milliseconds); none if there is no such issue. */
  readonly find: (
    marker: string,
    since: number,
  ) => Effect.Effect<number | undefined, IssueTrackerFailed>;
  /** Makes the issue and answers its number. */
  readonly create: (issue: NewIssue) => Effect.Effect<number, IssueTrackerFailed>;
  /** Whether the issue is open or closed now. */
  readonly stateOf: (number: number) => Effect.Effect<"open" | "closed", IssueTrackerFailed>;
}

/** Needed by `app`: where reports become issues (ADR 0013). */
export class IssueTracker extends Context.Service<IssueTracker, IssueTrackerShape>()(
  "@nabom/application/ports/issue-tracker/IssueTracker",
) {}
