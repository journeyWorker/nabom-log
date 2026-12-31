import {
  type BundlePhoto,
  bundleHead,
  bundleTail,
  calendarFiles,
  DEFAULT_ZONE,
  jsonText,
  toCloudEvent,
} from "@nabom/domain";
import { Clock, Duration, Effect, Result, type Schema } from "effect";
import { sha256Hex } from "../hash.ts";
import { Blobs } from "../ports/blobs.ts";
import { DataStore, type JobKind, type JobRow } from "../ports/data-store.ts";
import {
  BUILD_CHUNK,
  buildDetailOf,
  EIGHT_WEEKS,
  encodeDetail,
  prefixOf,
  SEVEN_DAYS,
} from "./jobs.ts";

const encoder = new TextEncoder();

/** A part of the bundle's text. Its values are the journal's and the store's own, so one that does not encode is a bug. */
const written = (part: Result.Result<string, Schema.SchemaError>) =>
  Effect.orDie(Effect.fromResult(part));

const putText = (key: string, text: string, contentType: string) =>
  Effect.gen(function* () {
    const blobs = yield* Blobs;
    const bytes = encoder.encode(text);
    yield* blobs.put(key, bytes, { sha256: yield* sha256Hex(bytes), contentType });
  });

/** A build job's new row: waiting at the beginning of the person's journal as it is now. */
export const newBuild = (kind: "export" | "backup", owner: string, id: string) =>
  Effect.gen(function* () {
    const store = yield* DataStore;
    const now = yield* Clock.currentTimeMillis;
    const head = yield* store.journalHead(owner);
    const detail = yield* encodeDetail({ head, next: 0, chunks: 0, events: 0 });
    return yield* store.createJob({
      owner,
      id,
      kind,
      state: "pending",
      reason: undefined,
      createdAt: now,
      expiresAt: now + Duration.toMillis(kind === "export" ? SEVEN_DAYS : EIGHT_WEEKS),
      detail,
    });
  });

const failed = (job: JobRow, reason: string): JobRow => ({ ...job, state: "failed", reason });

/**
 * One step of a build: a page of the journal as a chunk of CloudEvents; or, when the journal is read to where it ended,
 * the snapshot, the photos, the calendar files and the head and tail of the bundle. A bundle is the head, the chunks
 * joined by commas, and the tail (ADR 0014 decision 2), so no step holds more than a page. A step that finds the
 * journal or a file wrong ends the job as `failed` with its reason: the person asks again. Returns whether more remain.
 */
export const advanceBuild = Effect.fn("Data.advanceBuild")(function* (job: JobRow) {
  const store = yield* DataStore;
  const prefix = prefixOf(job.kind, job.owner, job.id);
  const detail = yield* buildDetailOf(job);
  const rows = yield* store.journalPage(job.owner, detail.next, detail.head, BUILD_CHUNK);
  if (rows.length > 0) {
    const texts: Array<string> = [];
    for (const row of rows) {
      const event = toCloudEvent(row);
      if (Result.isFailure(event)) {
        yield* store.saveJob(failed(job, event.failure));
        return false;
      }
      texts.push(yield* written(jsonText(event.success)));
    }
    yield* putText(`${prefix}chunk-${detail.chunks}.txt`, texts.join(","), "application/json");
    const last = rows.at(-1);
    yield* store.saveJob({
      ...job,
      detail: yield* encodeDetail({
        head: detail.head,
        next: last?.seq ?? detail.head,
        chunks: detail.chunks + 1,
        events: detail.events + rows.length,
      }),
    });
    return true;
  }
  // writes that arrived during the build belong to the bundle too: the events reach the head the snapshot is read at
  const head = yield* store.journalHead(job.owner);
  if (head > detail.head) {
    yield* store.saveJob({ ...job, detail: yield* encodeDetail({ ...detail, head }) });
    return true;
  }
  const { snapshot, photos } = yield* store.snapshotOf(job.owner);
  const bundlePhotos: ReadonlyArray<BundlePhoto> = photos;
  yield* putText(
    `${prefix}head.txt`,
    yield* written(bundleHead({ exportedAt: job.createdAt, zone: DEFAULT_ZONE, owner: job.owner })),
    "application/json",
  );
  yield* putText(
    `${prefix}tail.txt`,
    yield* written(bundleTail(snapshot, bundlePhotos)),
    "application/json",
  );
  if (job.kind === "export") {
    const files = calendarFiles(snapshot.schedule, job.createdAt);
    yield* putText(`${prefix}calendar.ics`, files.calendar, "text/calendar");
    yield* putText(`${prefix}someday.ics`, files.someday, "text/calendar");
  }
  yield* store.saveJob({ ...job, state: "ready" });
  return false;
});

export type { JobKind };
