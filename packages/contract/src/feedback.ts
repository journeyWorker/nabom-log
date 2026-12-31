import {
  FeedbackContext,
  FeedbackId,
  FeedbackKind,
  FeedbackState,
  FeedbackText,
  FeedbackUnread,
} from "@nabom/domain";
import { StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import { FeedbackCountTooLarge, FeedbackUnavailable } from "./errors.ts";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS, KEY_ERRORS, WRITE_AUTH_ERRORS } from "./operation-errors.ts";

/**
 * A report the person sent. `firstLine` is the first line of what they wrote. `state` is where it stands: `sent` (the
 * server has it), `delivered` (its issue is open), `done` (its issue is closed). `unread` says why the state could not be
 * read from the issue tracker this time: the state shown is the last one known.
 */
export const FeedbackReport = Schema.Struct({
  id: FeedbackId,
  kind: FeedbackKind,
  firstLine: Schema.String,
  /** Epoch milliseconds: when the server took the report. */
  createdAt: Schema.Int,
  state: FeedbackState,
  unread: Schema.optionalKey(FeedbackUnread),
});
export type FeedbackReport = typeof FeedbackReport.Type;

/** A report to send: the kind and the text are the person's; `context` is the whole of what goes with it, shown before sending. */
export const NewFeedbackReport = Schema.Struct({
  id: FeedbackId,
  kind: FeedbackKind,
  text: FeedbackText,
  context: FeedbackContext,
});
export type NewFeedbackReport = typeof NewFeedbackReport.Type;

/** The `feedback-reports` collection of the `app` plugin (ADR 0013). */
export const feedbackReports = {
  id: FeedbackId,
  item: FeedbackReport,
  query: { where: {}, sort: ["createdAt"], include: [], maxLimit: 50 },
  operations: {
    list: {
      effect: "read",
      schemaVersion: "1.0",
      idempotency: "none",
      key: "none",
      completion: "now",
      audience: ["member"],
      surfaces: ["http"],
      summary:
        "List the reports you sent, newest first, each with where it stands; a state that could not be read now is the last one known",
      errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
      examples: [],
    },
    create: {
      effect: "write",
      schemaVersion: "1.0",
      idempotency: "replay-safe",
      key: "required",
      completion: "pending",
      audience: ["member"],
      surfaces: ["http"],
      summary:
        "Send a suggestion or a trouble with what the device shows beside it; the answer is `sent` and the report becomes an issue afterwards, whenever GitHub can be reached (the same id is the same report)",
      input: NewFeedbackReport,
      output: FeedbackReport,
      errors: [
        ...WRITE_AUTH_ERRORS,
        ...KEY_ERRORS,
        FeedbackCountTooLarge,
        FeedbackUnavailable,
        StoreFailed,
      ],
      examples: [],
    },
  },
} as const;
