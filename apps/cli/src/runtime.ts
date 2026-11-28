import {
  type ArgvRefusal,
  argumentRecord,
  ArgumentsError,
  argvField,
  bindCursor,
  CommandFailure,
  CONTRACT_VERSION,
  decodeArguments,
  type Environment,
  Given,
  isJsonMode,
  pagingOf,
  runCommandLine,
  type RunnerHooks,
  SelfDescription,
  type Tool,
  type ToolInvocation,
  type Plan,
  type PlanHandler,
  runDestructive,
  unbindCursor,
} from "@journeykit/atip";
import { Cause, Effect, Result, Schema } from "effect";
import { isRecord } from "@nabom/contract";
import { Api } from "./client.ts";
import {
  emitFailure,
  emitHelp,
  emitInternal,
  emitOutcome,
  emitVersion,
  type Reported,
} from "./envelope.ts";
import { CursorInvalid, InputInvalid, InputTooLarge, rowOf } from "./failures.ts";
import { commandHelp, groupHelp, topHelp } from "./help.ts";
import type { CliIo, InputUnreadable } from "./io.ts";
import { serverOf } from "./server.ts";
import { uuidV7 } from "./ids.ts";
import { TOOL_NAME } from "./identity.ts";
import { INPUT_MAX_BYTES } from "./tool.ts";

export interface CliRun {
  readonly tool: Tool;
  readonly argv: ReadonlyArray<string>;
  readonly env: Environment;
  readonly io: CliIo;
}

/** A command's handler as the commands of this tool declare them: free of everything but the server and the tool's self-description. */
type Handler = (
  args: unknown,
) => Effect.Effect<unknown, CommandFailure, Api | SelfDescription | Given>;

const isHandler = (value: unknown): value is Handler => typeof value === "function";

/** The handler of a destructive command: the plan its preview shows and the commit that acts. */
type DestructiveHandler = PlanHandler<
  unknown,
  Plan,
  unknown,
  CommandFailure,
  Api | SelfDescription | Given,
  Api | SelfDescription | Given
>;

const isPlanHandler = (value: unknown): value is DestructiveHandler =>
  isRecord(value) && typeof value["plan"] === "function" && typeof value["commit"] === "function";

/** What a page of a paged command holds that the CLI reads: how many items, and the server's cursor. */
const Page = Schema.Struct({
  items: Schema.Array(Schema.Unknown),
  nextCursor: Schema.optionalKey(Schema.String),
});

/** A refusal of the parser as nabom's failure: a code nabom does not register is a usage problem, `USAGE`. */
const refusalOf = (refusal: ArgvRefusal): CommandFailure => {
  const code = rowOf(refusal.code) === undefined ? "USAGE" : refusal.code;
  const registered = rowOf(code)?.entry.reasons ?? [];
  const reason = registered.find((known) => known.reason === refusal.reason)?.reason;
  const { details, reason: _given, code: _code, ...own } = refusal;
  return new CommandFailure({
    ...own,
    code,
    ...(reason === undefined ? {} : { reason }),
    ...(details === undefined
      ? {}
      : {
          details: details.map((detail) => ({
            message: detail.message,
            ...(detail.field === undefined ? {} : { field: detail.field }),
            ...(detail.hint === undefined ? {} : { hint: detail.hint }),
          })),
        }),
  });
};

/** Arguments the command's decoder refuses: the user's value, named by its flag or operand. */
const usageOf = (invocation: ToolInvocation, error: ArgumentsError): CommandFailure => {
  const [issue] = error.issues;
  const field =
    issue === undefined
      ? undefined
      : (argvField(issue.pointer, invocation.command.operands) ?? issue.pointer);
  return new CommandFailure({
    code: "USAGE",
    message: error.issues.map((each) => each.message).join("; "),
    hint: `${TOOL_NAME} schema ${invocation.command.path.join(" ")} --json`,
    ...(field === undefined ? {} : { field }),
  });
};

const sourceOf = (
  io: CliIo,
  value: string,
): Effect.Effect<string, CommandFailure | InputUnreadable> => {
  const trimmed = value.trimStart();
  if (trimmed === "")
    return InputInvalid.fail({
      message: "--input is empty: give inline JSON, - for stdin, or a file",
      field: "--input",
      reason: "EMPTY",
    });
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return Effect.succeed(value);
  if (value === "-")
    return io.stdinIsTty
      ? InputInvalid.fail({
          message: "--input - reads stdin, and stdin is a terminal",
          field: "--input",
          reason: "STDIN_TTY",
        })
      : io.readStdin;
  return io.readFile(value);
};

/** `--input`'s value to its document: inline JSON, a file, or stdin. */
const readInput = Effect.fn("Cli.readInput")(function* (io: CliIo, value: string) {
  const text = yield* sourceOf(io, value).pipe(
    // failure-policy: an unreadable source is the user's input, INPUT_INVALID, with the cause in its message
    Effect.mapError((failure) =>
      failure instanceof CommandFailure
        ? failure
        : InputInvalid.make({ message: failure.message, field: "--input", reason: "UNREADABLE" }),
    ),
  );
  if (new TextEncoder().encode(text).length > INPUT_MAX_BYTES)
    return yield* InputTooLarge.fail({
      message: `--input is larger than ${INPUT_MAX_BYTES} bytes`,
      field: "--input",
      reason: "TOO_MANY_BYTES",
    });
  const document = Schema.decodeResult(Schema.fromJsonString(Schema.Unknown))(text);
  if (Result.isFailure(document))
    return yield* InputInvalid.fail({
      message: "--input is not JSON",
      field: "--input",
      reason: "NOT_JSON",
    });
  return document.success;
});

/**
 * Runs a command: the arguments decoded, a cursor unbound from the invocation it was issued for, the handler (the
 * server is the authority, so there are no preconditions here), and for a page its cursor bound again with the command
 * line that continues it.
 */
const execute = Effect.fn("Cli.execute")(function* (run: CliRun, invocation: ToolInvocation) {
  const { declaration, command } = invocation;
  const paged = command.options.some((option) => option.name === "cursor");
  const paging = pagingOf(CONTRACT_VERSION, invocation);
  const given = invocation.options["cursor"];
  const record = argumentRecord(declaration, invocation);
  let backend: string | undefined;
  if (paged && typeof given === "string") {
    const unbound = unbindCursor(given, paging.binding);
    if (Result.isFailure(unbound))
      return yield* CursorInvalid.fail({
        message: "the cursor was not issued by this command for these arguments",
        field: "--cursor",
        reason: unbound.failure,
      });
    backend = unbound.success;
  }
  // a write without `--operation` gets a key made here, so that it can be printed and a retry can repeat it
  const madeKey =
    command.options.some((option) => option.name === "operation") &&
    record["operation"] === undefined
      ? yield* uuidV7
      : undefined;
  const withKey = madeKey === undefined ? record : { ...record, operation: madeKey };
  const args = yield* decodeArguments(
    declaration,
    backend === undefined ? withKey : { ...withKey, cursor: backend },
    {
      env: run.env,
    },
  ).pipe(Effect.mapError((error) => usageOf(invocation, error)));
  const { handler } = declaration;
  const provide = <A, E>(effect: Effect.Effect<A, E, Api | SelfDescription | Given>) =>
    effect.pipe(
      Effect.provideService(Api, { base: serverOf(run.env), token: run.env["NABOM_TOKEN"] }),
      Effect.provideService(SelfDescription, run.tool),
      Effect.provideService(Given, {
        fromEnv: invocation.fromEnv,
        order: Object.keys(invocation.options),
      }),
    );
  if (isPlanHandler(handler)) {
    // the destructive exchange (spec 11): a preview unless `--commit` came with the digest of a preview
    const digest = invocation.options["plan-digest"];
    const withoutCommit = Object.fromEntries(
      Object.entries(invocation.options).filter(
        ([name]) => name !== "commit" && name !== "plan-digest",
      ),
    );
    const outcome = yield* provide(
      runDestructive(handler, args, {
        command: command.path.join(" "),
        // the key `nabom` made is not an argument: a preview and its commit are the same plan
        arguments: Object.fromEntries(
          Object.entries(record).filter(([name]) => name !== "operation"),
        ),
        previewArgv: pagingOf(CONTRACT_VERSION, { ...invocation, options: withoutCommit }).next(""),
        ...(typeof digest === "string" ? { commitDigest: digest } : {}),
      }),
    );
    if (outcome.committed)
      return {
        data: outcome.report,
        ...(madeKey === undefined ? {} : { operation: madeKey }),
      } satisfies Reported;
    return {
      data: {
        planDigest: outcome.planDigest,
        effects: outcome.plan.effects,
        committed: false,
      },
      next: [outcome.commitArgv],
    } satisfies Reported;
  }
  if (!isHandler(handler))
    return yield* Effect.die(new Error(`${command.path.join(" ")} has no handler`));
  const data = yield* provide(handler(args));
  if (!paged)
    return { data, ...(madeKey === undefined ? {} : { operation: madeKey }) } satisfies Reported;
  const page = yield* Schema.decodeUnknownEffect(Page)(data).pipe(Effect.orDie);
  if (page.nextCursor === undefined)
    return { data, page: { returned: page.items.length } } satisfies Reported;
  const nextCursor = bindCursor(page.nextCursor, paging.binding);
  return {
    data: { ...page, nextCursor },
    page: { returned: page.items.length, nextCursor },
    next: [paging.next(nextCursor)],
  } satisfies Reported;
});

/** One command line to its exit code. The caller runs the effect. */
export const runCli = Effect.fn("Cli.run")(function* (run: CliRun) {
  const { tool, argv, env, io } = run;
  const json = isJsonMode(argv);
  const hooks: RunnerHooks<CommandFailure, void, Reported, never> = {
    refusal: refusalOf,
    readInput: (value) => readInput(io, value),
    invalid: (failure, invocation) => {
      if (failure instanceof CommandFailure) return failure;
      if (failure instanceof ArgumentsError) return usageOf(invocation, failure);
      return new CommandFailure({ code: "USAGE", message: failure.message, field: "--fields" });
    },
    preconditions: () => Effect.void,
    execute: (invocation) => execute(run, invocation),
    emit: {
      version: emitVersion(io),
      help: (request) =>
        emitHelp(
          io,
          request.command !== undefined
            ? commandHelp(tool, request.command)
            : request.group !== undefined
              ? groupHelp(tool, request.group)
              : topHelp(tool),
        ),
      failure: (failure, site) =>
        emitFailure(
          io,
          { json, command: site.stage === "refused" ? site.command : site.invocation.command },
          failure,
        ),
      outcome: (reported, invocation) =>
        emitOutcome(io, { json, command: invocation.command }, reported),
      defect: (cause, invocation) =>
        emitInternal(io, { json, command: invocation.command }, Cause.pretty(cause)),
    },
  };
  return yield* runCommandLine(tool, argv, env, hooks);
});
