import { idSchema } from "@nabom/kernel";
import { Schema } from "effect";

export const FeedbackId = idSchema("fbk");

/** What a report is: a wish (`idea`, 제안) or something that is in the way (`bug`, 불편). There is no default. */
export const FEEDBACK_KINDS = ["idea", "bug"] as const;
export const FeedbackKind = Schema.Literals(FEEDBACK_KINDS);
export type FeedbackKind = typeof FeedbackKind.Type;

export const FEEDBACK_TEXT_MAX = 4000;
/** What the person wrote: at least one character that is not a blank. */
export const FeedbackText = Schema.String.check(
  Schema.isPattern(/\S/),
  Schema.isMaxLength(FEEDBACK_TEXT_MAX),
);

/**
 * The most reports one person may send on one calendar day of their time zone. A guard of the server against a client
 * that loops, not a limit a person ever sees (ADR 0013 decision 13).
 */
export const FEEDBACK_DAILY_LIMIT = 100;

/**
 * A report as the person sees where it stands: `sent` (the server has it), `delivered` (its issue is open), `done` (its
 * issue is closed).
 */
export const FEEDBACK_STATES = ["sent", "delivered", "done"] as const;
export const FeedbackState = Schema.Literals(FEEDBACK_STATES);
export type FeedbackState = typeof FeedbackState.Type;

/** The state of a report from its issue: the last state read from GitHub, if the issue was made at all. */
export const feedbackStateOf = (issue: "open" | "closed" | undefined): FeedbackState =>
  issue === "open" ? "delivered" : issue === "closed" ? "done" : "sent";

/**
 * What a read of the issue's state could not do: the issue tracker did not answer (`unreachable`), or answered that this
 * server may not read it (`refused`).
 */
export const FEEDBACK_UNREAD = ["unreachable", "refused"] as const;
export const FeedbackUnread = Schema.Literals(FEEDBACK_UNREAD);
export type FeedbackUnread = typeof FeedbackUnread.Type;
