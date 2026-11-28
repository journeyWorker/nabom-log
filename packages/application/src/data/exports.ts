import { type Export, ExportNotFound } from "@nabom/contract";
import { Clock, Effect } from "effect";
import type { BlobBody } from "../ports/blobs.ts";
import { Blobs } from "../ports/blobs.ts";
import { DataStore, type JobRow } from "../ports/data-store.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { newBuild } from "./build.ts";
import { buildDetailOf, prefixOf } from "./jobs.ts";
import { concatParts, type Part } from "./stream.ts";

/** An export as a person reads it: pending while the steps run, ready when the bundle can be received, or failed with why. */
export const exportView = Effect.fn("Data.exportView")(function* (job: JobRow) {
  const detail = yield* buildDetailOf(job);
  const view: Export = {
    id: job.id,
    state: job.state === "ready" ? "ready" : job.state === "failed" ? "failed" : "pending",
    createdAt: job.createdAt,
    ...(job.state === "ready" ? { expiresAt: job.expiresAt, events: detail.events } : {}),
    ...(job.reason === undefined ? {} : { reason: job.reason }),
  };
  return view;
});

/** Asks for an export: one job for one id, whoever asks again; the durable runner is handed it once. */
export const createExport = Effect.fn("Data.createExport")(function* (owner: string, id: string) {
  const starter = yield* JobStarter;
  const job = yield* newBuild("export", owner, id);
  if (job.state === "pending") yield* starter.start({ owner, id, kind: "export" });
  return yield* exportView(job);
});

/** An export of the person that has not expired. Another person's is the same answer as none. */
export const findExport = Effect.fn("Data.findExport")(function* (owner: string, id: string) {
  const store = yield* DataStore;
  const now = yield* Clock.currentTimeMillis;
  const job = yield* store.getJob(owner, id);
  if (job === undefined || job.kind !== "export" || job.expiresAt <= now)
    return yield* new ExportNotFound({ message: `you have no export ${id}, or it has expired` });
  return job;
});

/** The bundle of a ready export, as one stream of the files it is made of. */
export const openBundle = Effect.fn("Data.openBundle")(function* (owner: string, id: string) {
  const blobs = yield* Blobs;
  const job = yield* findExport(owner, id);
  if (job.state !== "ready")
    return yield* new ExportNotFound({ message: `the export ${id} is not ready to be received` });
  const detail = yield* buildDetailOf(job);
  const prefix = prefixOf("export", owner, id);
  const keys = [
    `${prefix}head.txt`,
    ...Array.from({ length: detail.chunks }, (_, n) => `${prefix}chunk-${n}.txt`),
    `${prefix}tail.txt`,
  ];
  const files = yield* Effect.forEach(keys, (key) => blobs.get(key));
  const parts: Array<Part> = [];
  files.forEach((file, at) => {
    if (file === undefined) return;
    // chunks are joined by commas; the head and the tail are not
    if (at > 1 && at < files.length - 1) parts.push(",");
    parts.push(file.body);
  });
  if (files.some((file) => file === undefined))
    return yield* new ExportNotFound({ message: `a file of the export ${id} is gone` });
  const body: BlobBody = { body: concatParts(parts), size: -1 };
  return body;
});

export type CalendarKind = "calendar" | "someday";

/** One of the two calendar files of a ready export. */
export const openCalendar = Effect.fn("Data.openCalendar")(function* (
  owner: string,
  id: string,
  kind: CalendarKind,
) {
  const blobs = yield* Blobs;
  const job = yield* findExport(owner, id);
  if (job.state !== "ready")
    return yield* new ExportNotFound({ message: `the export ${id} is not ready to be received` });
  const file = yield* blobs.get(`${prefixOf("export", owner, id)}${kind}.ics`);
  if (file === undefined)
    return yield* new ExportNotFound({ message: `the file of ${id} is gone` });
  return file;
});
