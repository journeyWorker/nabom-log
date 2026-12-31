/**
 * The `app` plugin's `feedback-reports` as the mock server runs it, by the rules of `packages/application/src/app/
 * feedback.ts` and its store: a report is kept under its id (the same id is the same report, whatever the key), a
 * person has at most `FEEDBACK_DAILY_LIMIT` reports of one day (the server's day, `DEFAULT_ZONE`) and the 101st is
 * refused with `FEEDBACK_COUNT_TOO_LARGE` (not retryable), a server with no credentials for the issue tracker says
 * `FEEDBACK_UNAVAILABLE` (retryable), and a list is the person's own reports newest first, each with the state of its
 * issue: a report whose issue is open or closed is `delivered` or `done`, one with no issue yet is `sent`; a state
 * that could not be read from the tracker (`github-down`: it did not answer, `github-denied`: it refused) is the last one
 * known with `unread` saying why. The input has been checked
 * by the contract's Schema before it gets here (`handlers.ts`), so a context with free text never reaches this file.
 */
import {
  AppSpec,
  FeedbackCountTooLarge,
  FeedbackUnavailable,
  failureParts,
  parseQuery,
  type FeedbackReport,
} from "@nabom/contract";
import {
  DEFAULT_ZONE,
  FEEDBACK_DAILY_LIMIT,
  feedbackStateOf,
  firstLineOf,
  todayIn,
} from "@nabom/domain";
import { Result } from "effect";
import { OWNER } from "../data/journal.ts";
import { implement, type Implementation } from "../outcome.ts";
import { listOf } from "../query.ts";
import { currentScenario } from "../scenario.ts";
import { Failed } from "../schedule.ts";
import { seedFeedback } from "./seed.ts";
import type { FeedbackMockRow } from "./state.ts";

export { seedFeedback };
export type { FeedbackMockRow };

const registry = AppSpec.collections["feedback-reports"].query;
const reportOps = AppSpec.collections["feedback-reports"].operations;

export const feedbackImplementations: Readonly<Record<string, Implementation>> = {
  "feedback-reports.list": implement(reportOps.list, (state, input) => {
    const parsed = parseQuery(registry, {
      ...input,
      sort: input.sort ?? [{ field: "createdAt", dir: "desc" }],
    });
    if (Result.isFailure(parsed)) throw new Failed(failureParts(parsed.failure));
    const page = listOf(
      state.feedback.filter((row) => row.owner === OWNER),
      (row) => ({ id: row.report.id, createdAt: row.report.createdAt }),
      parsed.success,
    );
    // the tracker is asked about the reports whose issue is not closed; when it does not answer, the last state is shown with why
    const scenario = currentScenario();
    const unread =
      scenario === "github-down"
        ? "unreachable"
        : scenario === "github-denied"
          ? "refused"
          : undefined;
    return {
      data: {
        ...page,
        items: page.items.map((row) => ({
          ...row.report,
          ...(unread !== undefined && row.issue === "open" ? { unread } : {}),
        })),
      },
    };
  }),
  "feedback-reports.create": implement(reportOps.create, (state, input) => {
    if (currentScenario() === "tracker-unset")
      throw new Failed(
        failureParts(
          new FeedbackUnavailable({
            message:
              "this server has no credentials for the issue tracker: it cannot take a report now",
          }),
        ),
      );
    const mine = state.feedback.filter((row) => row.owner === OWNER);
    const existing = mine.find((row) => row.report.id === input.id);
    if (existing !== undefined) return { data: existing.report, scopes: [] };
    const now = Date.now();
    const sentToday = mine.filter(
      (row) => todayIn(DEFAULT_ZONE, row.report.createdAt) === todayIn(DEFAULT_ZONE, now),
    ).length;
    if (sentToday >= FEEDBACK_DAILY_LIMIT || currentScenario() === "limit")
      throw new Failed(
        failureParts(
          new FeedbackCountTooLarge({
            message: `you sent ${FEEDBACK_DAILY_LIMIT} reports today: send this one again tomorrow`,
          }),
        ),
      );
    const report: FeedbackReport = {
      id: input.id,
      kind: input.kind,
      firstLine: firstLineOf(input.text),
      createdAt: now,
      state: feedbackStateOf(undefined),
    };
    state.feedback.push({
      owner: OWNER,
      report,
      text: input.text,
      context: input.context,
      issue: undefined,
    });
    return { data: report, scopes: [] };
  }),
};
