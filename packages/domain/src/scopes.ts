import { Result } from "effect";
import { dataScopes } from "./data/scopes.ts";
import { recordScopes } from "./record/scopes.ts";
import { routineScopes } from "./routine/scopes.ts";
import { scheduleScopes } from "./schedule/scopes.ts";
import type { JournalFact } from "./journal-fact.ts";

/**
 * The ranges of the calendar a journal row touches, by the plugin that wrote it. A module this table does not know is a
 * failure, never skipped: skipping would leave a device showing what it should have read again (ADR 0004 decision 8).
 */
export const scopesOf = (
  module: string,
  fact: JournalFact,
): Result.Result<ReadonlyArray<string>, string> =>
  module === "data"
    ? dataScopes(fact)
    : module === "schedule"
      ? scheduleScopes(fact)
      : module === "routine"
        ? routineScopes(fact)
        : module === "record"
          ? recordScopes(fact)
          : Result.fail(`the journal has a row of the module ${module}, which has no ranges`);
