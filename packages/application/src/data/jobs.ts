import { ImportAdds, ImportCount } from "@nabom/contract";
import { Day } from "@nabom/domain";
import { StoreFailed } from "@nabom/kernel";
import { Duration, Effect, Schema } from "effect";
import type { JobKind, JobRow } from "../ports/data-store.ts";

/** A bundle and a restore's preview are kept for seven days (ADR 0014 decision 5 and 7). */
export const SEVEN_DAYS = Duration.days(7);
/** The weekly copy is kept for eight weeks. */
export const EIGHT_WEEKS = Duration.weeks(8);
/**
 * What one run of the Cron does at most. A Worker invocation may make about a thousand subrequests (D1, R2, Workflows);
 * a person's copy costs about four, an expired job about five, so the three together stay well inside it. What a run
 * leaves is taken up by the next one: the position is the `jobs` table itself.
 */
export const DAILY_LIMITS = { expired: 50, resumed: 50, backups: 100, keys: 1000 } as const;
export type DailyLimits = { readonly [Kind in keyof typeof DAILY_LIMITS]?: number };

/** Events a step of a build reads: enough to be few steps, few enough to stay inside what a Worker may do in one. */
export const BUILD_CHUNK = 200;
/** Events a step of a restore writes: one atomic batch of the journal and the rows. */
export const RESTORE_CHUNK = 25;
/** The largest file a preview reads in one request: parsing it is the one step that cannot be divided. */
export const PREVIEW_MAX_BYTES = 1_500_000;

/** How far a build is. `head` is where the person's journal ended when it began: the bundle is of that moment. */
export const BuildDetail = Schema.Struct({
  head: Schema.Int,
  next: Schema.Int,
  chunks: Schema.Int,
  events: Schema.Int,
});
export type BuildDetail = typeof BuildDetail.Type;

export const RestoreDetail = Schema.Struct({
  digest: Schema.String,
  bundleOwner: Schema.String,
  exportedAt: Schema.String,
  range: Schema.optionalKey(Schema.Struct({ from: Day, to: Day })),
  adds: ImportAdds,
  alreadyThere: Schema.Int,
  notEntered: Schema.Array(ImportCount),
  /** The files of events to add, and how many of them are written. */
  chunks: Schema.Int,
  cursor: Schema.Int,
  added: Schema.Int,
  appliedAlready: Schema.Int,
  /** A step about to be written: how many records it adds, kept so that a retry after a crash still counts them as added. */
  inflight: Schema.optionalKey(Schema.Struct({ cursor: Schema.Int, adds: Schema.Int })),
  appliedNotEntered: Schema.Array(ImportCount),
  /** The day the restore was asked on: the day of the fact that it happened. */
  today: Schema.optionalKey(Day),
});
export type RestoreDetail = typeof RestoreDetail.Type;

const decodeBuild = Schema.decodeUnknownEffect(Schema.fromJsonString(BuildDetail));
const decodeRestore = Schema.decodeUnknownEffect(Schema.fromJsonString(RestoreDetail));
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
/** The text of a job's state. It is made here from values JSON holds, so one that does not encode is a bug. */
export const encodeDetail = (detail: unknown) => Effect.orDie(encodeJson(detail));

const corrupt = (error: unknown) =>
  new StoreFailed({
    message: `the state of a job does not read: ${error instanceof Error ? error.message : String(error)}`,
  });

export const buildDetailOf = (job: JobRow) =>
  decodeBuild(job.detail).pipe(Effect.mapError(corrupt));
export const restoreDetailOf = (job: JobRow) =>
  decodeRestore(job.detail).pipe(Effect.mapError(corrupt));

/** Where a job keeps its files: under its kind and its owner, so a person's keys are never another's. */
export const prefixOf = (kind: JobKind, owner: string, id: string): string => {
  switch (kind) {
    case "export":
      return `exports/${owner}/${id}/`;
    case "backup":
      return `backups/${owner}/${id}/`;
    case "import":
      return `imports/${owner}/${id}/`;
  }
};

/** The idempotency key of step `n` of a restore: the restore's own timestamp and a number, in the form a key has. */
export const stepKey = (importId: string, n: number): string =>
  `${importId.slice(4, 28)}${n.toString(16).padStart(12, "0")}`;
