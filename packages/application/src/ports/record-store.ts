import type { ParsedQuery } from "@nabom/contract";
import {
  DayState,
  EmotionState,
  PhotoState,
  RECORD_REFUSALS,
  type RecordDecision,
  type RecordWorld,
} from "@nabom/domain";
import type { InputInvalid, StoreFailed } from "@nabom/kernel";
import { Context, type Effect, Schema } from "effect";
import type { CommitErrors, CommitRequestKey } from "./commit-key.ts";

/** A command the rule refused, with its reason; the use case turns it into the operation's failure. */
export class RecordRefused extends Schema.TaggedError<RecordRefused>()("RecordRefused", {
  reason: Schema.Literals(RECORD_REFUSALS),
}) {}

/** What a write answers and what a retry of it gets back: the end of the journal, the ranges touched, the rows loaded after it. */
export const RecordWritten = Schema.Struct({
  head: Schema.Int,
  scopes: Schema.Array(Schema.String),
  emotions: Schema.Array(EmotionState),
  days: Schema.Array(DayState),
  photos: Schema.Array(PhotoState),
});
export type RecordWritten = typeof RecordWritten.Type;

/** The rows a command loads before it decides. A row that is not there is simply not loaded. */
export interface RecordReader {
  /** The person's emotions: the sixteen they started with, as changed since, and the ones they added (deleted too), each in its place (`emotionsOf`). */
  readonly emotions: Effect.Effect<void, StoreFailed>;
  readonly day: (day: string) => Effect.Effect<void, StoreFailed>;
  readonly photo: (id: string) => Effect.Effect<void, StoreFailed>;
  readonly photosOn: (day: string) => Effect.Effect<void, StoreFailed>;
  /** Whether the person uploaded this photo. */
  readonly upload: (id: string) => Effect.Effect<void, StoreFailed>;
  readonly snapshot: () => RecordWorld;
}

/** A file that was uploaded: what the store knows of it, never the bytes. */
export interface UploadedFile {
  readonly id: string;
  readonly size: number;
  readonly thumbnailSize: number;
  readonly imageSha256: string;
  readonly thumbnailSha256: string;
  /** When it was uploaded, in epoch milliseconds: how old a file nobody attached is. */
  readonly uploadedAt: number;
}

/** An upload nobody put on a day, by its owner. */
export interface StaleUpload {
  readonly owner: string;
  readonly id: string;
}

export interface RecordStoreShape {
  readonly listDays: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<DayState>, StoreFailed>;
  /** One day whole, or nothing when it holds nothing. */
  readonly findDay: (
    owner: string,
    day: string,
  ) => Effect.Effect<DayState | undefined, StoreFailed>;
  /** Every emotion of the person, hidden ones too. A list of a few, so it is read whole. */
  readonly listEmotions: (owner: string) => Effect.Effect<ReadonlyArray<EmotionState>, StoreFailed>;
  readonly listPhotos: (
    owner: string,
    query: ParsedQuery,
    count: number,
  ) => Effect.Effect<ReadonlyArray<PhotoState>, StoreFailed>;
  /** One command, written once: the store folds the decision's events over the loaded rows and commits them with the idempotency record. */
  readonly write: (
    request: CommitRequestKey,
    run: (reader: RecordReader) => Effect.Effect<RecordDecision, StoreFailed | InputInvalid>,
  ) => Effect.Effect<RecordWritten, CommitErrors | RecordRefused>;
  /** The upload of this person with this id (another person's is not found). */
  readonly findUpload: (
    owner: string,
    id: string,
  ) => Effect.Effect<UploadedFile | undefined, StoreFailed>;
  /** The uploads older than `before` (epoch ms) that were never put on a day: a photo taken off a day is not one of them. */
  readonly staleUploads: (
    before: number,
    limit: number,
  ) => Effect.Effect<ReadonlyArray<StaleUpload>, StoreFailed>;
  /**
   * Takes the upload's row away if it is still one the sweep may take: older than `before` and on no day, never on one.
   * One statement, so a photo put on a day since the sweep looked is not taken: the answer says whether this call took the
   * row, and only the one that did may delete the files.
   */
  readonly claimUpload: (
    owner: string,
    id: string,
    before: number,
  ) => Effect.Effect<boolean, StoreFailed>;
  /** Records the upload unless its id has one: the answer says whether this call is the one that made it. */
  readonly saveUpload: (owner: string, file: UploadedFile) => Effect.Effect<boolean, StoreFailed>;
}

/** Needed by `record`: the SQL facade of the days, the emotions and the photos, and the journal's write path for them. */
export class RecordStore extends Context.Service<RecordStore, RecordStoreShape>()(
  "@nabom/application/ports/record-store/RecordStore",
) {}
