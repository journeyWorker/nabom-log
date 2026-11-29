import type { BundlePhoto, ExportSnapshot, JournalEntry, RestoredFact } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { CommitErrors } from "./commit-key.ts";

/** What a job is for: an export a person asked for, the weekly copy of the server, or the restore of a file. */
export type JobKind = "export" | "backup" | "import";

/**
 * A piece of work that takes more than one request (ADR 0014 decisions 5 and 9). `detail` is the job's own state as JSON
 * text, read with the Schema of its kind: how far it is, so that a run that stops can be taken up where it stopped.
 */
export interface JobRow {
  readonly owner: string;
  readonly id: string;
  readonly kind: JobKind;
  readonly state: string;
  readonly reason: string | undefined;
  /** Epoch milliseconds. */
  readonly createdAt: number;
  /** Epoch milliseconds: after it the job and its files are deleted. */
  readonly expiresAt: number;
  readonly detail: string;
}

/** What a stored upload and a stored job say of themselves is enough; the files are the blob store's. */
export interface StickerSlotQuery {
  readonly routineIds: ReadonlyArray<string>;
}

export interface DataStoreShape {
  /** Writes the job unless the person already has one with this id; either way the row that is stored. */
  readonly createJob: (job: JobRow) => Effect.Effect<JobRow, StoreFailed>;
  readonly getJob: (owner: string, id: string) => Effect.Effect<JobRow | undefined, StoreFailed>;
  readonly saveJob: (job: JobRow) => Effect.Effect<void, StoreFailed>;
  /** The jobs of the kinds that are not finished, oldest first, at most `limit`. */
  readonly openJobs: (
    states: ReadonlyArray<string>,
    limit: number,
  ) => Effect.Effect<ReadonlyArray<JobRow>, StoreFailed>;
  /** The jobs of a person of a kind that are in one of the states. */
  readonly jobsOf: (
    owner: string,
    kind: JobKind,
    states: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlyArray<JobRow>, StoreFailed>;
  readonly expiredJobs: (
    now: number,
    limit: number,
  ) => Effect.Effect<ReadonlyArray<JobRow>, StoreFailed>;
  readonly deleteJob: (owner: string, id: string) => Effect.Effect<void, StoreFailed>;
  /** Deletes the answers kept for commands committed before `before` (epoch ms), at most `limit`; how many went. */
  readonly expireKeys: (before: number, limit: number) => Effect.Effect<number, StoreFailed>;

  /** The last `seq` of a person's journal: 0 for an empty one. */
  readonly journalHead: (owner: string) => Effect.Effect<number, StoreFailed>;
  /** The rows after `after` up to `head`, in order, at most `limit`. */
  readonly journalPage: (
    owner: string,
    after: number,
    head: number,
    limit: number,
  ) => Effect.Effect<ReadonlyArray<JournalEntry>, StoreFailed>;
  /** The rows of every plugin as they are now, and the photos that are on days with the hash of their file. */
  readonly snapshotOf: (
    owner: string,
  ) => Effect.Effect<
    { readonly snapshot: ExportSnapshot; readonly photos: ReadonlyArray<BundlePhoto> },
    StoreFailed
  >;
  /** Who has a journal and no job with this id, in order, at most `limit`: where a run that started copies for some people takes up. */
  readonly ownersWithoutJob: (
    id: string,
    limit: number,
  ) => Effect.Effect<ReadonlyArray<string>, StoreFailed>;
  /** Whether any person has a job with this id. */
  readonly jobNamed: (id: string) => Effect.Effect<boolean, StoreFailed>;

  /** Which of these event ids the person's journal holds. */
  readonly heldEventIds: (
    owner: string,
    ids: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlySet<string>, StoreFailed>;
  /** Which of these `<module>:<kind>/<id>` subjects the person holds now. */
  readonly heldSubjects: (
    owner: string,
    keys: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlySet<string>, StoreFailed>;
  /** The `<routineId>|<day>` of every sticker on these routines. */
  readonly heldStickerSlots: (
    owner: string,
    routineIds: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlySet<string>, StoreFailed>;

  /**
   * The records of a file that were found to fit, written once under `key`: each journal row with its own id, its day, its
   * reason and the person as its actor, in the order given, with the rows of the plugins they change. The same key again
   * answers as the first time.
   */
  readonly restore: (request: {
    readonly owner: string;
    readonly key: string;
    readonly facts: ReadonlyArray<RestoredFact>;
  }) => Effect.Effect<{ readonly head: number; readonly written: number }, CommitErrors>;
  /** The fact that a file was brought in, written once under `key`. */
  readonly recordImport: (request: {
    readonly owner: string;
    readonly key: string;
    readonly day: string;
    readonly importId: string;
    readonly bundleOwner: string;
    readonly exportedAt: string;
    readonly added: number;
    readonly alreadyThere: number;
    readonly notEntered: number;
  }) => Effect.Effect<number, CommitErrors>;
}

/** Needed by `data`: the jobs, the journal as a whole, and the one write path of a restore. */
export class DataStore extends Context.Service<DataStore, DataStoreShape>()(
  "@nabom/application/ports/data-store/DataStore",
) {}
