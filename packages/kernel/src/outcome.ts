import { Schema } from "effect";

/**
 * What a method gives back: the value, or the handle of work that is not finished (a Workflow). The handle reads for
 * as long as the work is kept; when it finishes is not promised.
 */
export const Outcome = <A extends Schema.Top>(value: A) =>
  Schema.Union([
    Schema.TaggedStruct("done", { value }),
    Schema.TaggedStruct("pending", { handle: Schema.String }),
  ]);
