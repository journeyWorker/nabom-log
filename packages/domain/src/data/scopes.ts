import { Result } from "effect";
import type { JournalFact } from "../journal-fact.ts";
import { DATA_DATA } from "./events.ts";

/**
 * A restore touches no range of its own: the records it brought in are rows of their plugins and carry their own ranges.
 * A `data` row that is not one this plugin writes is a failure, never skipped.
 */
export const dataScopes = (fact: JournalFact): Result.Result<ReadonlyArray<string>, string> =>
  Object.hasOwn(DATA_DATA, fact.type)
    ? Result.succeed([])
    : Result.fail(`the data plugin has no event ${fact.type}`);
