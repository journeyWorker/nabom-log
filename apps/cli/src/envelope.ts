/**
 * What nabom prints of an atip answer. atip writes each answer as one envelope line: JSON mode prints that line, text
 * mode prints the report on stdout and diagnostics (errors, next steps) on stderr. Both tell the idempotency key nabom
 * made for a write that was given none.
 */
import { type CliIo, CONDITIONS, conditionOf, renderCliStep, type Tool } from "@monotide/atip";
import { isRecord } from "@nabom/contract";
import { Effect, Ref, Schema } from "effect";
import { MadeKey } from "./client.ts";
import type { Requires } from "./commands.ts";
import { TOOL_NAME } from "./identity.ts";

const Arguments = Schema.Record(Schema.String, Schema.Json);

const Answered = Schema.fromJsonString(
  Schema.Struct({
    ok: Schema.Boolean,
    data: Schema.optionalKey(Schema.Unknown),
    error: Schema.optionalKey(
      Schema.Struct({
        code: Schema.String,
        message: Schema.String,
        field: Schema.optionalKey(Schema.String),
        expected: Schema.optionalKey(Schema.Array(Schema.String)),
        hint: Schema.optionalKey(
          Schema.Struct({
            text: Schema.optionalKey(Schema.String),
            operation: Schema.optionalKey(Schema.String),
            arguments: Schema.optionalKey(Arguments),
          }),
        ),
      }),
    ),
    meta: Schema.Struct({
      operation: Schema.optionalKey(Schema.String),
      next: Schema.optionalKey(
        Schema.Array(
          Schema.Struct({ operation: Schema.String, arguments: Schema.optionalKey(Arguments) }),
        ),
      ),
    }),
  }),
);
type Step = NonNullable<(typeof Answered)["Type"]["meta"]["next"]>[number];

/** The envelope as it was written, every member kept in its place. */
const Whole = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));
const jsonOf = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** A word of a command line as a shell reads it back. */
const shellWord = (word: string): string =>
  /^[A-Za-z0-9_.,:=/@-]+$/u.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`;

/** A step as the command line a person types: the runner's rendering, without its `--json`. */
const commandOf = (tool: Tool<Requires>, step: Step): string =>
  [TOOL_NAME, ...renderCliStep(tool.catalog("cli"), step).slice(0, -1)].map(shellWord).join(" ");

/** A value for a person: a string as it is, anything else as JSON. */
const scalar = (value: unknown): Effect.Effect<string> =>
  typeof value === "string" ? Effect.succeed(value) : Effect.orDie(jsonOf(value));

/** The report for a person: one `key: value` line per member, a list's items one per line. */
const textOf = Effect.fnUntraced(function* (data: unknown) {
  if (!isRecord(data)) return `${yield* scalar(data)}\n`;
  const lines: Array<string> = [];
  for (const [key, value] of Object.entries(data)) {
    if (!Array.isArray(value)) lines.push(`${key}: ${yield* scalar(value)}`);
    else {
      lines.push(`${key}:`);
      for (const item of value) lines.push(`  ${yield* scalar(item)}`);
    }
  }
  return `${lines.join("\n")}\n`;
});

/** Whether the server may have acted on the request, so repeating it needs the same idempotency key. */
const mayHaveRun = (answer: (typeof Answered)["Type"]): boolean => {
  if (answer.ok) return true;
  if (answer.error === undefined) return false;
  // a transport timeout or cut-off answer (SERVER_UNAVAILABLE) may happen after the server received the write
  if (answer.error.code === "SERVER_UNAVAILABLE") return true;
  const condition = conditionOf(answer.error.code);
  return condition === undefined || !CONDITIONS[condition].refused;
};

/** Prints one answer of atip's, given as its envelope line, as JSON or for a person. */
export const emit = Effect.fn("Envelope.emit")(function* (
  io: CliIo,
  tool: Tool<Requires>,
  json: boolean,
  line: string,
) {
  const answer = yield* Effect.orDie(Schema.decodeEffect(Answered)(line));
  // any answer where the write may have run (success, or a non-refused failure such as timeout or store failure) tells its key
  const key = mayHaveRun(answer) ? yield* Ref.get(yield* MadeKey) : undefined;
  if (json) {
    if (key === undefined) return yield* io.stdout(line);
    const whole = yield* Effect.orDie(Schema.decodeEffect(Whole)(line));
    const { meta } = whole;
    const told = {
      ...whole,
      meta: { ...(isRecord(meta) ? meta : {}), "x-idempotency-key": key },
    };
    return yield* io.stdout(`${yield* Effect.orDie(Schema.encodeEffect(Whole)(told))}\n`);
  }
  if (answer.data !== undefined) yield* io.stdout(yield* textOf(answer.data));
  if (key !== undefined && answer.ok)
    yield* io.stdout(
      `idempotency-key: ${key} (repeat the command with --idempotency-key ${key} to retry it)\n`,
    );
  const { error } = answer;
  if (error !== undefined) {
    const { operation } = answer.meta;
    const command = operation === undefined ? "" : ` ${operation.replaceAll(".", " ")}`;
    const { hint } = error;
    const advice =
      hint?.operation === undefined
        ? hint?.text
        : commandOf(tool, {
            operation: hint.operation,
            ...(hint.arguments === undefined ? {} : { arguments: hint.arguments }),
          });
    const lines = [
      `${TOOL_NAME}${command}: ${error.code}: ${error.message}`,
      ...(error.field === undefined ? [] : [`  field: ${error.field}`]),
      ...(error.expected === undefined ? [] : [`  expected: ${error.expected.join(", ")}`]),
      ...(advice === undefined ? [] : [`  hint: ${advice}`]),
      ...(key === undefined
        ? []
        : [`  idempotency-key: ${key} (repeat with --idempotency-key ${key} to retry)`]),
    ];
    yield* io.stderr(`${lines.join("\n")}\n`);
  }
  for (const step of answer.meta.next ?? []) yield* io.stderr(`next: ${commandOf(tool, step)}\n`);
});
