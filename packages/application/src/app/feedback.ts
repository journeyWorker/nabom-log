import {
  AppSpec,
  encodeCursor,
  FeedbackCountTooLarge,
  FeedbackUnavailable,
  type FeedbackReport,
  type NewFeedbackReport,
  parseQuery,
  type Scalar,
} from "@nabom/contract";
import {
  dayOf,
  FEEDBACK_DAILY_LIMIT,
  type FeedbackUnread,
  feedbackStateOf,
  firstLineOf,
} from "@nabom/domain";
import type { Call } from "@nabom/kernel";
import { Clock, Effect } from "effect";
import { DayStarts } from "../ports/day-starts.ts";
import { type FeedbackRow, FeedbackStore } from "../ports/feedback-store.ts";
import { IssueTracker } from "../ports/issue-tracker.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { keyOf, viaOf } from "../ports/key.ts";

const registry = AppSpec.collections["feedback-reports"].query;

/** How many issues one read of the list asks the tracker about: the newest that are not closed. The rest show the last state known. */
const READS_PER_LIST = 10;
const READ_CONCURRENCY = 5;

/** A report as its sender reads it: what they wrote's first line, and where it stands. */
const reportOf = (row: FeedbackRow, unread?: FeedbackUnread): FeedbackReport => ({
  id: row.id,
  kind: row.kind,
  firstLine: firstLineOf(row.text),
  createdAt: row.createdAt,
  state: feedbackStateOf(row.issueState),
  ...(unread === undefined ? {} : { unread }),
});

/**
 * Takes a report: it is kept under the command's key, a second sending is the same report, and the filing as an issue
 * is handed to the durable runner. The answer does not wait for GitHub, so GitHub being down loses nothing. A server
 * that has no credentials for the tracker says so (`FEEDBACK_UNAVAILABLE`) instead of keeping reports it cannot file.
 */
export const sendReport = Effect.fn("App.sendReport")(function* (
  call: Call,
  input: NewFeedbackReport,
) {
  const store = yield* FeedbackStore;
  const tracker = yield* IssueTracker;
  const starter = yield* JobStarter;
  const days = yield* DayStarts;
  if (!tracker.configured)
    return yield* new FeedbackUnavailable({
      message: "this server has no credentials for the issue tracker: it cannot take a report now",
    });
  const owner = call.principal.id;
  const key = yield* keyOf(call);
  const now = yield* Clock.currentTimeMillis;
  const row: FeedbackRow = {
    owner,
    id: input.id,
    kind: input.kind,
    text: input.text,
    context: input.context,
    createdAt: now,
    // the day is the server's, the person's own (D65): the device's "today" is not asked, since what the count guards against is a client that is wrong
    day: dayOf(now, yield* days.of(owner)),
    state: "received",
    issueNumber: undefined,
    issueState: undefined,
    checkedAt: undefined,
    reason: undefined,
    updatedAt: now,
  };
  const stored = yield* store
    .receive(
      viaOf(call, { owner, method: "feedback-reports.create", key, input }),
      row,
      FEEDBACK_DAILY_LIMIT,
    )
    .pipe(
      Effect.catchTag("FeedbackLimitReached", () =>
        Effect.fail(
          new FeedbackCountTooLarge({
            message: `you sent ${FEEDBACK_DAILY_LIMIT} reports today: send this one again tomorrow`,
          }),
        ),
      ),
    );
  // the report is kept; a runner that did not start is started by the Cron
  if (stored.state !== "filed")
    yield* starter
      .start({ owner, id: stored.id, kind: "feedback" })
      .pipe(Effect.ignore({ log: "Warn" }));
  return reportOf(stored);
});

/**
 * The person's reports, newest first. A report whose issue is not closed is asked about on the tracker (at most
 * {@link READS_PER_LIST} of the page), so that `done` is known when the list is opened; one that cannot be read keeps
 * the state last known and says why it was not read.
 */
export const listReports = Effect.fn("App.listReports")(function* (
  call: Call,
  input: Parameters<typeof parseQuery>[1],
) {
  const store = yield* FeedbackStore;
  const tracker = yield* IssueTracker;
  const parsed = yield* Effect.fromResult(
    parseQuery(registry, { ...input, sort: input.sort ?? [{ field: "createdAt", dir: "desc" }] }),
  );
  const rows = yield* store.list(call.principal.id, parsed, parsed.limit + 1);
  const page = rows.slice(0, parsed.limit);
  const now = yield* Clock.currentTimeMillis;
  const toRead = tracker.configured
    ? page
        .filter((row) => row.issueNumber !== undefined && row.issueState !== "closed")
        .slice(0, READS_PER_LIST)
    : [];
  const read = new Map<string, FeedbackRow | FeedbackUnread>();
  yield* Effect.forEach(
    toRead,
    (row) =>
      Effect.gen(function* () {
        if (row.issueNumber === undefined) return;
        const state = yield* tracker.stateOf(row.issueNumber).pipe(
          Effect.map((issueState): { readonly state: "open" | "closed" } => ({
            state: issueState,
          })),
          // failure-policy: a state that cannot be read is shown as the last one known, with the reason
          Effect.catchTag("IssueTrackerFailed", (failed) =>
            Effect.succeed({ unread: failed.reason }),
          ),
        );
        if ("unread" in state) {
          read.set(row.id, state.unread);
          return;
        }
        const next: FeedbackRow = { ...row, issueState: state.state, checkedAt: now };
        if (state.state !== row.issueState) yield* store.save(next);
        read.set(row.id, next);
      }),
    { concurrency: READ_CONCURRENCY },
  );
  const items = page.map((row) => {
    const result = read.get(row.id);
    if (result === undefined) return reportOf(row);
    return typeof result === "string" ? reportOf(row, result) : reportOf(result);
  });
  const last = page.at(-1);
  if (rows.length <= parsed.limit || last === undefined) return { items };
  const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.createdAt), last.id];
  return { items, nextCursor: encodeCursor(parsed.digest, values) };
});
