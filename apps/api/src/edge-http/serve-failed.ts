import { Schema } from "effect";

/**
 * The handler under us rejected: what it was thrown is `cause`, and the entry throws it on to the platform as it is.
 * The router answers every failure of a route itself, so this is the sign-in library or the platform, not a use case.
 */
export class ServeFailed extends Schema.TaggedError<ServeFailed>()("ServeFailed", {
  cause: Schema.Defect(),
}) {}
