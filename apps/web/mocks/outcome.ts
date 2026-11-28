/** What an operation of the mock returns, and the shape of the table that holds them. */
import type { MockState } from "./types.ts";

export interface Outcome {
  readonly data: unknown;
  /** The ranges of the calendar a write touched; a read has none. */
  readonly scopes?: ReadonlyArray<string>;
}

export type Implementation = (state: MockState, input: never) => Outcome;
