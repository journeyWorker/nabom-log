import { type AnyDefinedError, defineError, PlanStale } from "@journeykit/atip";
import { FAILURE_CODES, InputInvalidCode, InternalCode } from "@nabom/contract";

/**
 * The codes the CLI itself returns, as atip's core defines them (spec 7.3.1) and as `defineError` derives their exit
 * from the condition of their name. The codes of the API are the contract's rows (`FAILURE_CODES`): the CLI does not
 * redefine them.
 */
export const Usage = defineError({
  code: "USAGE",
  exit: 2,
  retryable: false,
  meaning: "The command line is not one nabom reads",
  fix: "Run nabom schema --json",
});

export const UnknownCommand = defineError({
  code: "UNKNOWN_COMMAND",
  exit: 2,
  retryable: false,
  meaning: "No command has these words",
  fix: "List the commands: nabom schema --json",
});

export const CommandRequired = defineError({
  code: "COMMAND_REQUIRED",
  meaning: "A group or nabom itself ran without a command",
  fix: "Name one of the commands in error.expected: nabom schema --json",
});

export const InputConflict = defineError({
  code: "INPUT_CONFLICT",
  meaning: "A value of the --input document and an argument of the command line differ",
  fix: "Give the value once, in the document or on the command line",
});

export const InputTooLarge = defineError({
  code: "INPUT_TOO_LARGE",
  meaning: "The --input document is larger than the command takes",
  fix: "Send a smaller document",
  reasons: {
    TOO_MANY_BYTES: {
      meaning: "The document has more bytes than the command takes",
      fix: "Send a smaller document",
    },
  },
});

export const CursorInvalid = defineError({
  code: "CURSOR_INVALID",
  meaning: "The cursor was not issued by this command, or was issued for other arguments",
  fix: "Continue with the command line of meta.next of the page that issued the cursor",
  reasons: {
    FOREIGN: {
      meaning: "nabom did not issue this cursor",
      fix: "Use the nextCursor of an earlier answer",
    },
    ARGUMENTS_CHANGED: {
      meaning: "The cursor was issued for other arguments",
      fix: "Repeat the arguments of the page that issued it, changing at most --limit",
    },
  },
});

export const SkillNotFound = defineError({
  code: "SKILL_NOT_FOUND",
  meaning: "No guide has this name",
  fix: "List the guides: nabom skills show --json",
});

export const ServerUnavailable = defineError({
  code: "SERVER_UNAVAILABLE",
  meaning: "The server did not answer, or answered something that is not a nabom envelope",
  fix: "Check that the server is up and that NABOM_URL names it, then repeat the command",
});

export const TodayRequired = defineError({
  code: "TODAY_REQUIRED",
  meaning: "The command needs today's date and nabom could not work it out: nothing was sent",
  fix: "Give today's date as --today YYYY-MM-DD",
});

/** The codes every command can return: the command line, a bug, the server not answering, and a route it lacks. */
export const GENERIC_ERRORS = [
  "USAGE",
  "INTERNAL",
  "SERVER_UNAVAILABLE",
  "ROUTE_NOT_FOUND",
] as const;

/**
 * `INPUT_INVALID` as the API's row (`InputInvalidCode`, whose carriers the operations declare) with the reasons atip
 * reserves for `--input` (spec 7.3.3): the CLI's own parser refuses a document with them.
 */
export const InputInvalid = defineError({
  code: "INPUT_INVALID",
  exit: 2,
  retryable: false,
  meaning: InputInvalidCode.entry.meaning,
  fix: InputInvalidCode.entry.fix,
  carriers: InputInvalidCode.carriers,
  reasons: {
    UNREADABLE: {
      meaning: "The --input source cannot be read",
      fix: "Give inline JSON, a readable file, or -",
    },
    STDIN_TTY: {
      meaning: "--input - reads stdin and stdin is a terminal",
      fix: "Pipe the document in, or give it inline",
    },
    EMPTY: {
      meaning: "The --input value is empty",
      fix: "Give inline JSON, a file, or - for stdin",
    },
    NOT_JSON: { meaning: "The --input document is not JSON", fix: "Send one JSON object" },
    NOT_OBJECT: {
      meaning: "The --input document is not a JSON object",
      fix: "Send one JSON object",
    },
    BATCH_UNSUPPORTED: {
      meaning: "The command takes one document, not a batch",
      fix: "Send one JSON object",
    },
    UNKNOWN_KEY: {
      meaning: "The document has a key the command does not take",
      fix: "Use the keys of nabom schema <command> --json",
    },
    FLAG_ONLY_KEY: {
      meaning: "The document has a key that is a flag only",
      fix: "Give that option on the command line",
    },
    INVALID_VALUE: {
      meaning: "A value of the document is outside its argument's domain",
      fix: "Send a value of the argument's domain",
    },
  },
});

const CORE: ReadonlyArray<AnyDefinedError> = [
  Usage,
  UnknownCommand,
  CommandRequired,
  InternalCode,
  InputInvalid,
  InputConflict,
  InputTooLarge,
  CursorInvalid,
  SkillNotFound,
  ServerUnavailable,
  PlanStale,
  TodayRequired,
];

const API: ReadonlyArray<AnyDefinedError> = FAILURE_CODES;

/** Every code nabom can print, once: its own and the API's. */
export const REGISTRY: ReadonlyArray<AnyDefinedError> = [
  ...CORE,
  ...API.filter((row) => !CORE.some((core) => core.code === row.code)),
];

/** The registered row of a code, if there is one. */
export const rowOf = (code: string): AnyDefinedError | undefined =>
  REGISTRY.find((row) => row.code === code);
