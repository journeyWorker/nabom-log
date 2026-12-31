import { Day } from "@nabom/domain";
import { definePort, idSchema, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import { ExportNotFound, ImportConflict, ImportNotFound } from "./errors.ts";
import { AUTH_ERRORS, WRITE_AUTH_ERRORS } from "./operation-errors.ts";

/** How many events of one range of the calendar came after the position the device last saw. */
export const ScopeCount = Schema.Struct({ scope: Schema.String, count: Schema.Int });
export type ScopeCount = typeof ScopeCount.Type;

/**
 * The only question the registry of `events` allows: what changed after `seq`, by range. The answer is a hint with no
 * contents; the device reads again the ranges it shows. The end of the person's journal is in `meta.head`.
 */
export const Summarize = Schema.Struct({
  where: Schema.Struct({
    seq: Schema.Struct({ $gt: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
  }),
  groupBy: Schema.Tuple([Schema.Literal("scope")]),
});
export type Summarize = typeof Summarize.Type;

export const Summary = Schema.Struct({ items: Schema.Array(ScopeCount) });
export type Summary = typeof Summary.Type;

export const ExportId = idSchema("exp");
export const ImportId = idSchema("imp");

/** An export a person asked for: it is made in steps, so it is `pending` until it can be received (`ready`), or it could not be made. */
export const Export = Schema.Struct({
  id: ExportId,
  state: Schema.Literals(["pending", "ready", "failed"]),
  /** Epoch milliseconds. */
  createdAt: Schema.Int,
  /** Epoch milliseconds: a bundle is kept for seven days and then it is not opened. */
  expiresAt: Schema.optionalKey(Schema.Int),
  /** How many events the bundle holds, once it is ready. */
  events: Schema.optionalKey(Schema.Int),
  reason: Schema.optionalKey(Schema.String),
});
export type Export = typeof Export.Type;

export const NewExport = Schema.Struct({ id: ExportId });

export const ImportCount = Schema.Struct({ reason: Schema.String, count: Schema.Int });

/** What a file brings, by kind. Counts and days only: no title, no text, no email or name of anyone. */
export const ImportAdds = Schema.Struct({
  plans: Schema.Int,
  routines: Schema.Int,
  stickers: Schema.Int,
  emotions: Schema.Int,
  diaries: Schema.Int,
  /** Not in a preview made before days had memos (version 15), which is kept for its seven days. */
  memos: Schema.optionalKey(Schema.Int),
  photos: Schema.Int,
  records: Schema.Int,
});

/**
 * A file's preview and, after it is applied, its progress. `planDigest` is the confirmation number: a restore is applied
 * only with the number this preview gave. `otherAccount` says the file was made by another account (its `owner` is an
 * internal number); the restore then needs the person's confirmation.
 */
export const Import = Schema.Struct({
  id: ImportId,
  state: Schema.Literals(["previewed", "applying", "done", "failed", "closed"]),
  planDigest: Schema.String,
  /** False until the restore is asked for: a preview changes nothing. */
  committed: Schema.Boolean,
  otherAccount: Schema.Boolean,
  exportedAt: Schema.String,
  range: Schema.optionalKey(Schema.Struct({ from: Day, to: Day })),
  adds: ImportAdds,
  alreadyThere: Schema.Int,
  notEntered: Schema.Array(ImportCount),
  expiresAt: Schema.Int,
  progress: Schema.optionalKey(Schema.Struct({ done: Schema.Int, total: Schema.Int })),
  result: Schema.optionalKey(
    Schema.Struct({
      added: Schema.Int,
      alreadyThere: Schema.Int,
      notEntered: Schema.Array(ImportCount),
    }),
  ),
  reason: Schema.optionalKey(Schema.String),
});
export type Import = typeof Import.Type;

export const ApplyImport = Schema.Struct({
  id: ImportId,
  planDigest: Schema.String,
  /** Needed when the file was made by another account: the person confirms that it is added to their own records. */
  confirmOtherAccount: Schema.optionalKey(Schema.Boolean),
  today: Day,
});
export type ApplyImport = typeof ApplyImport.Type;

export const ImportRef = Schema.Struct({ id: ImportId });

const dataWrite = {
  effect: "write",
  schemaVersion: "1.0",
  idempotency: "replay-safe",
  key: "none",
  completion: "pending",
  audience: ["member"],
  surfaces: ["http"],
} as const;

/** The `data` plugin's port. In this increment: what changed in a person's journal since the device last looked. */
export const DataSpec = definePort("data/Data", {
  version: 1,
  stability: "alpha",
  suite: "data/Data@1",
  collections: {
    exports: {
      id: ExportId,
      item: Export,
      operations: {
        create: {
          ...dataWrite,
          surfaces: ["http", "cli", "mcp"],
          summary:
            "Ask for an export of all your records; it is made in steps and the answer is `pending` until it is ready (the same id is the same export)",
          input: NewExport,
          output: Export,
          errors: [...WRITE_AUTH_ERRORS, InputInvalid, ExportNotFound, StoreFailed],
          examples: [],
        },
        get: {
          effect: "read",
          schemaVersion: "1.0",
          idempotency: "none",
          key: "none",
          completion: "now",
          audience: ["member"],
          surfaces: ["http", "cli", "mcp"],
          summary:
            "Read an export's state; a ready one is received at `GET /v1/exports/{id}/bundle` (the bundle), `/calendar` and `/someday` (iCalendar)",
          errors: [...AUTH_ERRORS, ExportNotFound, StoreFailed],
          examples: [],
        },
      },
    },
    imports: {
      id: ImportId,
      item: Import,
      operations: {
        get: {
          effect: "read",
          schemaVersion: "1.0",
          idempotency: "none",
          key: "none",
          completion: "now",
          audience: ["member"],
          surfaces: ["http", "cli", "mcp"],
          summary:
            "Read a file's preview and the progress of its restore. The preview is made by `POST /v1/imports?id=imp_…` with the bundle as the body",
          errors: [...AUTH_ERRORS, ImportNotFound, StoreFailed],
          examples: [],
        },
        apply: {
          ...dataWrite,
          effect: "destructive",
          surfaces: ["http", "cli", "mcp"],
          on: "item",
          summary:
            "Restore a previewed file into your records, with the preview's confirmation number: records are added and never overwritten; the answer is `applying` while the server works",
          input: ApplyImport,
          output: Import,
          errors: [...WRITE_AUTH_ERRORS, InputInvalid, ImportNotFound, ImportConflict, StoreFailed],
          examples: [],
        },
        delete: {
          ...dataWrite,
          effect: "destructive",
          completion: "now",
          summary: "Close a preview that was not applied; nothing of your records changes",
          input: ImportRef,
          output: ImportRef,
          errors: [...WRITE_AUTH_ERRORS, ImportNotFound, ImportConflict, StoreFailed],
          examples: [],
        },
      },
    },
    events: {
      id: Schema.String,
      item: ScopeCount,
      operations: {
        summarize: {
          effect: "read",
          summary: "Count the events after a position, by range of the calendar",
          input: Summarize,
          output: Summary,
          schemaVersion: "1.0",
          errors: [...AUTH_ERRORS, InputInvalid, StoreFailed],
          idempotency: "none",
          key: "none",
          completion: "now",
          audience: ["member"],
          surfaces: ["http", "cli", "mcp"],
          examples: [],
        },
      },
    },
  },
});
