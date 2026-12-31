import { type AnyDefinedError, conditionOf, CoreErrors, defineError } from "@monotide/atip";
import { type ContractOperation, FAILURE_CODES } from "@nabom/contract";

/** The codes the CLI itself returns, beside atip's core codes, which the package registers. */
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

/** The codes of the API that atip has a code of its own for: the CLI answers atip's. */
const CORE: Readonly<Record<string, AnyDefinedError>> = {
  INPUT_INVALID: CoreErrors.INPUT_INVALID,
  INTERNAL: CoreErrors.INTERNAL,
  // the API's name for a key that was used with another input
  OPERATION_REUSED: CoreErrors.IDEMPOTENCY_KEY_CONFLICT,
};

/** Every code of the API as the CLI answers it, by the API's name. */
const API: ReadonlyMap<string, AnyDefinedError> = new Map(
  FAILURE_CODES.map(({ code, retryable, meaning, fix }) => [
    code,
    CORE[code] ??
      defineError({
        code,
        meaning,
        fix,
        // a `FAILED` code alone says for itself whether it may be retried; every other condition fixes it
        ...(conditionOf(code) === "FAILED" ? { retryable } : {}),
      }),
  ]),
);

/** The tool's registry beside what atip registers itself. */
export const REGISTRY: ReadonlyArray<AnyDefinedError> = [
  ...[...API].filter(([code]) => CORE[code] === undefined).map(([, row]) => row),
  ServerUnavailable,
  TodayRequired,
];

/** What the CLI answers for a code of the API; `undefined` for a code this nabom does not know. */
export const rowOf = (code: string): AnyDefinedError | undefined => API.get(code);

/** What the CLI answers for a failure an operation declares. */
export const rowOfFailure = (
  failure: ContractOperation["spec"]["errors"][number],
): AnyDefinedError => {
  const code = FAILURE_CODES.find((row) =>
    row.carriers.some((carrier) => carrier === failure),
  )?.code;
  const row = code === undefined ? undefined : rowOf(code);
  if (row === undefined) throw new Error(`${failure.name} has no registered code`);
  return row;
};
