import { Context, type Effect } from "effect";

export interface BackgroundShape {
  /**
   * Runs the work after the answer has gone (the Worker's `waitUntil`): the caller does not wait for it and does not see its
   * failure, which is told in the log. The work has its services already.
   */
  readonly run: (work: Effect.Effect<unknown, unknown>) => Effect.Effect<void>;
}

/** What a read uses to ask for what it lacks without making the person wait for it: the weather of a place read for the first time. */
export class Background extends Context.Service<Background, BackgroundShape>()(
  "@nabom/application/ports/background",
) {}
