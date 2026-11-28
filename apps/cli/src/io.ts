import { Schema } from "effect";
import type { Effect } from "effect";

/** An `--input` source that could not be read. */
export class InputUnreadable extends Schema.TaggedError<InputUnreadable>()("InputUnreadable", {
  message: Schema.String,
}) {}

/** What the CLI does to the world: the entry (`main.ts`) provides it, the envelope module is the only writer. */
export interface CliIo {
  readonly stdout: (text: string) => Effect.Effect<void>;
  readonly stderr: (text: string) => Effect.Effect<void>;
  readonly readFile: (path: string) => Effect.Effect<string, InputUnreadable>;
  readonly readStdin: Effect.Effect<string, InputUnreadable>;
  readonly stdinIsTty: boolean;
}
