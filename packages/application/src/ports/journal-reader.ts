import type { JournalFact } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface JournalRow {
  readonly module: string;
  readonly fact: JournalFact;
}

export interface JournalReaderShape {
  /** The end of a person's journal now: the `seq` of its last row, 0 for none. */
  readonly head: (owner: string) => Effect.Effect<number, StoreFailed>;
  /** The end of a person's journal and the rows after `after` up to it. */
  readonly since: (
    owner: string,
    after: number,
  ) => Effect.Effect<
    { readonly head: number; readonly rows: ReadonlyArray<JournalRow> },
    StoreFailed
  >;
}

/**
 * A person's journal, read in order by position. Needed by `data`, and by the edge, which says with each read of a person
 * how far their journal had reached when it was made.
 */
export class JournalReader extends Context.Service<JournalReader, JournalReaderShape>()(
  "@nabom/application/ports/journal-reader/JournalReader",
) {}
