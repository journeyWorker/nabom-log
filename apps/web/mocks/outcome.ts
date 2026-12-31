/** What an operation of the mock returns, and the shape of the table that holds them. */
import { Result, Schema } from "effect";
import type { MockState } from "./types.ts";

export interface Outcome {
  readonly data: unknown;
  /** The ranges of the calendar a write touched; a read has none. */
  readonly scopes?: ReadonlyArray<string>;
}

/** An operation of the mock. It checks that its input has the shape it reads, so anyone may hand it one. */
export type Implementation = (state: MockState, input: unknown) => Outcome;

/**
 * `run` behind a check against its operation's input Schema. Only the shape is checked (what the TypeScript type says):
 * a route has already held its input to every rule of the Schema, and a test of the mock's rules hands short ids
 * straight to the table.
 */
export const implement = <Input extends Schema.Codec<unknown, unknown>>(
  operation: { readonly input: Input },
  run: (state: MockState, input: Input["Type"]) => Outcome,
): Implementation => {
  const decode = Schema.decodeUnknownResult(Schema.toType(operation.input), {
    disableChecks: true,
  });
  const takes = (input: unknown): input is Input["Type"] => Result.isSuccess(decode(input));
  return (state, input) => {
    if (!takes(input)) throw new Error("the mock was handed an input of another operation's shape");
    return run(state, input);
  };
};
