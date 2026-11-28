import type { JournalFact } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export interface JournalRow {
  readonly module: string;
  readonly fact: JournalFact;
}

export interface JournalReaderShape {
  /** The end of a person's journal and the rows after `after` up to it. */
  readonly since: (
    owner: string,
    after: number,
  ) => Effect.Effect<
    { readonly head: number; readonly rows: ReadonlyArray<JournalRow> },
    StoreFailed
  >;
}

/** Needed by `data`: a person's journal, read in order by position. */
export class JournalReader extends Context.Service<JournalReader, JournalReaderShape>()(
  "@nabom/application/ports/journal-reader/JournalReader",
) {}
