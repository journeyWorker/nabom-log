import { issueBody, issueTitle, labelsOf, markerOf } from "@nabom/domain";
import { Clock, Duration, Effect } from "effect";
import { FeedbackStore } from "../ports/feedback-store.ts";
import { IssueTracker } from "../ports/issue-tracker.ts";
import { JobStarter } from "../ports/job-starter.ts";

/** A report the runner left `received` for an hour has no runner (it was never started, or it ended without a word): start one. */
const RECEIVED_IDLE = Duration.hours(1);
/** A report the runner gave up on is tried again after half a day: the Cron that finds it runs once a day. */
const FAILED_IDLE = Duration.hours(12);
/** What one run of the Cron starts at most: a Worker may make about a thousand subrequests. */
export const FEEDBACK_RESUME_LIMIT = 50;

/** Gets the token the next steps call GitHub with, and keeps it in memory: a step of its own, so that its CPU is not another's. */
export const authorizeTracker = Effect.fn("App.authorizeTracker")(function* () {
  const tracker = yield* IssueTracker;
  yield* tracker.authorize;
});

/**
 * Makes the issue of a report and answers its number (ADR 0013 decisions 2, 5 and 14); it writes nothing of its own. It
 * looks for an issue with the report's marker before it makes one, so a run that made the issue and lost the answer ends
 * with one issue. The Workflow keeps the number as the step's result, so the step that writes it can be tried again without
 * this one running again. A failure of the tracker fails the step: the Workflow tries again with a pause. No number: the
 * report is gone.
 */
export const fileIssue = Effect.fn("App.fileIssue")(function* (owner: string, id: string) {
  const store = yield* FeedbackStore;
  const tracker = yield* IssueTracker;
  const row = yield* store.get(owner, id);
  if (row === undefined) return undefined;
  if (row.state === "filed" && row.issueNumber !== undefined) return row.issueNumber;
  const found = yield* tracker.find(markerOf(id), row.createdAt);
  return (
    found ??
    (yield* tracker.create({
      title: issueTitle(row.kind, row.text),
      body: issueBody(id, row.text, row.context),
      labels: labelsOf(row.kind),
    }))
  );
});

/** Writes that the report's issue exists: the number, and that it is open. The same number again changes nothing. */
export const keepIssue = Effect.fn("App.keepIssue")(function* (
  owner: string,
  id: string,
  number: number,
) {
  const store = yield* FeedbackStore;
  const row = yield* store.get(owner, id);
  if (row === undefined || row.state === "filed") return;
  const now = yield* Clock.currentTimeMillis;
  yield* store.save({
    ...row,
    state: "filed",
    issueNumber: number,
    issueState: "open",
    checkedAt: now,
    reason: undefined,
    updatedAt: now,
  });
});

/** The runner gave up for now: the report stays, marked `failed` with why; the Cron starts it again later. */
export const failFeedback = Effect.fn("App.failFeedback")(function* (
  owner: string,
  id: string,
  reason: string,
) {
  const store = yield* FeedbackStore;
  const row = yield* store.get(owner, id);
  if (row === undefined || row.state === "filed") return;
  const now = yield* Clock.currentTimeMillis;
  yield* store.save({ ...row, state: "failed", reason: reason.slice(0, 200), updatedAt: now });
});

/** What the Cron does for reports: hands the runner the ones that have none. How many. */
export const resumeFeedback = Effect.fn("App.resumeFeedback")(function* (
  limit: number = FEEDBACK_RESUME_LIMIT,
) {
  const store = yield* FeedbackStore;
  const starter = yield* JobStarter;
  const now = yield* Clock.currentTimeMillis;
  const rows = yield* store.stalled(
    now - Duration.toMillis(RECEIVED_IDLE),
    now - Duration.toMillis(FAILED_IDLE),
    limit,
  );
  for (const row of rows) yield* starter.start({ owner: row.owner, id: row.id, kind: "feedback" });
  return rows.length;
});
