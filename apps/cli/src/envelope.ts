/**
 * The envelope (atip/1 section 5-7): the one module that writes to stdout and stderr. JSON mode prints exactly one
 * compact envelope on stdout and nothing on stderr; text mode prints the report on stdout and diagnostics (errors,
 * next steps) on stderr.
 */
import {
  CONTRACT,
  CONTRACT_VERSION,
  type CommandDescription,
  type CommandFailure,
  nextStep,
  withJson,
} from "@journeykit/atip";
import { isRecord } from "@nabom/contract";
import { Effect } from "effect";
import { rowOf } from "./failures.ts";
import type { CliIo } from "./io.ts";
import { TOOL_NAME } from "./identity.ts";
import { VERSION } from "./tool.ts";

/** What a command answered: its data, and for a page the paging of the answer and the command that continues it. */
export interface Reported {
  readonly data: unknown;
  readonly page?: { readonly returned: number; readonly nextCursor?: string };
  readonly next?: ReadonlyArray<ReadonlyArray<string>>;
  /** The idempotency key nabom made for a write that was given none: shown so that the command can be repeated. */
  readonly operation?: string;
}

export interface EmitContext {
  readonly json: boolean;
  /** The command the invocation reached, when its words named one. */
  readonly command?: CommandDescription | undefined;
}

/** `meta.schemaVersion` of an invocation that reached no report. */
const ENVELOPE_VERSION = "1.0";

const metaOf = (
  context: EmitContext,
  reported?: Pick<Reported, "page" | "next" | "operation">,
  output?: string,
) => {
  const [declared] = context.command?.outputs ?? [];
  const next = (reported?.next ?? []).map((argv) =>
    nextStep(TOOL_NAME, context.json ? withJson(argv) : argv),
  );
  return {
    schemaVersion: declared?.schemaVersion ?? ENVELOPE_VERSION,
    tool: TOOL_NAME,
    toolVersion: VERSION,
    ...(context.command === undefined ? {} : { command: context.command.path.join(" ") }),
    contract: CONTRACT,
    contractVersion: CONTRACT_VERSION,
    ...(output === undefined ? {} : { output }),
    ...(next.length === 0 ? {} : { next }),
    ...(reported?.page === undefined ? {} : { page: reported.page }),
    ...(reported?.operation === undefined ? {} : { "x-operation": reported.operation }),
  };
};

const nextLines = (meta: { readonly next?: ReadonlyArray<{ readonly command: string }> }): string =>
  (meta.next ?? []).map((step) => `next: ${step.command}\n`).join("");

const scalar = (value: unknown): string =>
  typeof value === "string" ? value : JSON.stringify(value);

/** The report for a person: one `key: value` line per member, a list's items one per line. */
const textOf = (data: unknown): string => {
  if (!isRecord(data)) return `${scalar(data)}\n`;
  return Object.entries(data)
    .map(([key, value]) =>
      Array.isArray(value)
        ? [`${key}:`, ...value.map((item) => `  ${scalar(item)}`)].join("\n")
        : `${key}: ${scalar(value)}`,
    )
    .join("\n")
    .concat("\n");
};

/** Prints a command's answer; exit 0. */
export const emitOutcome = Effect.fn("Envelope.outcome")(function* (
  io: CliIo,
  context: EmitContext,
  reported: Reported,
) {
  const [declared] = context.command?.outputs ?? [];
  const meta = metaOf(context, reported, declared?.name);
  if (context.json)
    yield* io.stdout(`${JSON.stringify({ ok: true, data: reported.data, meta })}\n`);
  else {
    yield* io.stdout(textOf(reported.data));
    if (reported.operation !== undefined)
      yield* io.stdout(
        `operation: ${reported.operation} (repeat the command with --operation ${reported.operation} to retry it)\n`,
      );
    yield* io.stderr(nextLines(meta));
  }
  return 0;
});

const emptyToUndefined = <A>(list: ReadonlyArray<A> | undefined): ReadonlyArray<A> | undefined =>
  list === undefined || list.length === 0 ? undefined : list;

/** Prints a failure; the exit is its code's, from the registry. */
export const emitFailure = Effect.fn("Envelope.failure")(function* (
  io: CliIo,
  context: EmitContext,
  failure: CommandFailure,
) {
  const row = rowOf(failure.code);
  if (row === undefined)
    return yield* Effect.die(new Error(`${failure.code} is not in the registry`));
  const reasons = row.entry.reasons ?? [];
  const reason =
    failure.reason !== undefined && reasons.some((known) => known.reason === failure.reason)
      ? failure.reason
      : undefined;
  const expected = emptyToUndefined(failure.expected);
  const suggestions = emptyToUndefined(failure.suggestions);
  const details = emptyToUndefined(failure.details);
  const error = {
    code: failure.code,
    ...(reason === undefined ? {} : { reason }),
    message: failure.message,
    retryable: row.entry.retryable,
    hint: failure.hint ?? row.entry.fix,
    ...(failure.field === undefined ? {} : { field: failure.field }),
    ...(expected === undefined ? {} : { expected }),
    ...(failure.received === undefined ? {} : { received: failure.received }),
    ...(suggestions === undefined ? {} : { suggestions }),
    ...(details === undefined
      ? {}
      : {
          details: details.map((detail) => ({
            code: failure.code,
            message: detail.message,
            ...(detail.field === undefined ? {} : { field: detail.field }),
            ...(detail.hint === undefined ? {} : { hint: detail.hint }),
          })),
        }),
  };
  const meta = metaOf(context, failure.next === undefined ? undefined : { next: failure.next });
  if (context.json) yield* io.stdout(`${JSON.stringify({ ok: false, error, meta })}\n`);
  else {
    const lines = [
      `${TOOL_NAME}${context.command === undefined ? "" : ` ${context.command.path.join(" ")}`}: ${error.code}: ${error.message}`,
      ...(error.field === undefined ? [] : [`  field: ${error.field}`]),
      ...(expected === undefined ? [] : [`  expected: ${expected.join(", ")}`]),
      `  hint: ${error.hint}`,
    ];
    yield* io.stderr(`${lines.join("\n")}\n${nextLines(meta)}`);
  }
  return row.entry.exit;
});

/** A bug: `INTERNAL`, exit 1, with what is known of the cause in the message. */
export const emitInternal = Effect.fn("Envelope.internal")(function* (
  io: CliIo,
  context: EmitContext,
  message: string,
) {
  const row = rowOf("INTERNAL");
  if (row === undefined) return yield* Effect.die(new Error("INTERNAL is not in the registry"));
  const error = {
    code: row.code,
    message: `nabom failed on a bug: ${message}`,
    retryable: row.entry.retryable,
    hint: row.entry.fix,
  };
  if (context.json)
    yield* io.stdout(`${JSON.stringify({ ok: false, error, meta: metaOf(context) })}\n`);
  else yield* io.stderr(`${TOOL_NAME}: ${error.code}: ${error.message}\n`);
  return row.entry.exit;
});

/** `--version`: `nabom <version>` in both modes (spec 4.4.1). */
export const emitVersion = Effect.fn("Envelope.version")(function* (io: CliIo) {
  yield* io.stdout(`${TOOL_NAME} ${VERSION}\n`);
  return 0;
});

/** `--help` in text mode. */
export const emitHelp = Effect.fn("Envelope.help")(function* (io: CliIo, text: string) {
  yield* io.stdout(`${text}\n`);
  return 0;
});
