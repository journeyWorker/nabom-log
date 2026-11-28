import { FEEDBACK_KINDS } from "@nabom/domain";
import { Schema } from "effect";

/**
 * The fields of the page that writes a report (`page:feedback`): the kind (`""` until one is chosen: there is no
 * default) and the words. What goes along with the report is not typed, so it is not a draft.
 */
export const FeedbackFields = Schema.Struct({
  kind: Schema.Literals(["", ...FEEDBACK_KINDS]),
  text: Schema.String,
});
export type FeedbackFields = typeof FeedbackFields.Type;

export const BLANK_REPORT: FeedbackFields = { kind: "", text: "" };
