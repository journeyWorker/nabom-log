import { Schema } from "effect";

/**
 * One row of a code table. `code` is `<SUBJECT>_<CONDITION>`; the condition fixes the exit of a command line and the
 * default retryability. The HTTP status is not here: an edge decides it.
 */
export const FailureRow = Schema.Struct({
  code: Schema.String,
  condition: Schema.String,
  retryable: Schema.Boolean,
  meaning: Schema.String,
  fix: Schema.String,
});
export type FailureRow = typeof FailureRow.Type;

/** The input is not one the method reads: a key in the wrong form, a key made too far ahead, a field that is wrong. */
export class InputInvalid extends Schema.TaggedError<InputInvalid>()("InputInvalid", {
  message: Schema.String,
  field: Schema.optionalKey(Schema.String),
  hint: Schema.optionalKey(Schema.String),
}) {}

/** A key that was already used for a different input. */
export class OperationReused extends Schema.TaggedError<OperationReused>()("OperationReused", {
  message: Schema.String,
}) {}

/** A key older than the retention of its record, with no record left: the command is not run again. */
export class OperationExpired extends Schema.TaggedError<OperationExpired>()("OperationExpired", {
  message: Schema.String,
}) {}

/** The store did not take the write within its retries (a busy journal); nothing was written. */
export class StoreUnavailable extends Schema.TaggedError<StoreUnavailable>()("StoreUnavailable", {
  message: Schema.String,
}) {}

/** The store failed and whether the write happened is not known: send the same command with the same key again. */
export class StoreFailed extends Schema.TaggedError<StoreFailed>()("StoreFailed", {
  message: Schema.String,
}) {}
