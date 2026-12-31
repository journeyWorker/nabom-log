import {
  type Import,
  ImportConflict,
  ImportInvalid,
  ImportNotFound,
  ImportTooLarge,
} from "@nabom/contract";
import {
  BUNDLE_FORMAT,
  CloudEvent,
  countAdds,
  factOfCloudEvent,
  ImportedBundle,
  planRestore,
  type RestoredFact,
  type RestoreReason,
  subjectsNamed,
} from "@nabom/domain";
import { InputInvalid, StoreFailed } from "@nabom/kernel";
import { Clock, Duration, Effect, Result, Schema } from "effect";
import { sha256Hex } from "../hash.ts";
import { Blobs } from "../ports/blobs.ts";
import { DataStore, type JobRow } from "../ports/data-store.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { checkToday } from "../today.ts";
import {
  encodeDetail,
  PREVIEW_MAX_BYTES,
  prefixOf,
  RESTORE_CHUNK,
  restoreDetailOf,
  SEVEN_DAYS,
  stepKey,
} from "./jobs.ts";

const encoder = new TextEncoder();
const FormatOnly = Schema.fromJsonString(
  Schema.Struct({ format: Schema.optionalKey(Schema.Unknown) }),
);
const decodeFormat = Schema.decodeUnknownResult(FormatOnly);
const decodeBundle = Schema.decodeUnknownResult(Schema.fromJsonString(ImportedBundle));
const ChunkText = Schema.fromJsonString(Schema.Array(CloudEvent));
const decodeChunk = Schema.decodeUnknownEffect(ChunkText);
const encodeChunk = Schema.encodeEffect(ChunkText);

/** The records of a file left out, by reason, as the screens read them: only counts, never what the records said. */
const countsOf = (reasons: ReadonlyArray<string>) => {
  const counts = new Map<string, number>();
  for (const reason of reasons) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts]
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([reason, count]) => ({ reason, count }));
};

const mergeCounts = (
  a: ReadonlyArray<{ readonly reason: string; readonly count: number }>,
  b: ReadonlyArray<{ readonly reason: string; readonly count: number }>,
) => {
  const counts = new Map<string, number>();
  for (const each of [...a, ...b])
    counts.set(each.reason, (counts.get(each.reason) ?? 0) + each.count);
  return [...counts]
    .toSorted(([x], [y]) => (x < y ? -1 : 1))
    .map(([reason, count]) => ({ reason, count }));
};

const UNIT = 90;

/** What the account holds of what a file's records name, asked a few at a time: a statement binds at most 100 values. */
const basisOf = Effect.fn("Data.basisOf")(function* (
  owner: string,
  restored: ReadonlyArray<RestoredFact>,
) {
  const store = yield* DataStore;
  const named = subjectsNamed(restored);
  if (Result.isFailure(named))
    return yield* new ImportInvalid({ message: named.failure, reason: "unreadable" });
  const eventIds = new Set<string>();
  const ids = restored.map((each) => each.id);
  for (let at = 0; at < ids.length; at += UNIT)
    for (const id of yield* store.heldEventIds(owner, ids.slice(at, at + UNIT))) eventIds.add(id);
  const subjects = new Set<string>();
  for (let at = 0; at < named.success.length; at += UNIT)
    for (const key of yield* store.heldSubjects(owner, named.success.slice(at, at + UNIT)))
      subjects.add(key);
  const routines = named.success
    .filter((key) => key.startsWith("routine:routine/"))
    .map((key) => key.slice("routine:routine/".length));
  const slots = new Set<string>();
  for (let at = 0; at < routines.length; at += UNIT)
    for (const slot of yield* store.heldStickerSlots(owner, routines.slice(at, at + UNIT)))
      slots.add(slot);
  return { eventIds, subjects, slots };
});

/** An import as a person reads it. */
export const importView = Effect.fn("Data.importView")(function* (job: JobRow) {
  const detail = yield* restoreDetailOf(job);
  const state =
    job.state === "previewed" ||
    job.state === "applying" ||
    job.state === "done" ||
    job.state === "failed" ||
    job.state === "closed"
      ? job.state
      : "failed";
  const view: Import = {
    id: job.id,
    state,
    planDigest: detail.digest,
    committed: state !== "previewed" && state !== "closed",
    otherAccount: detail.bundleOwner !== job.owner,
    exportedAt: detail.exportedAt,
    ...(detail.range === undefined ? {} : { range: detail.range }),
    adds: detail.adds,
    alreadyThere: detail.alreadyThere,
    notEntered: detail.notEntered,
    expiresAt: job.expiresAt,
    ...(state === "applying" || state === "done"
      ? { progress: { done: detail.cursor, total: detail.chunks } }
      : {}),
    ...(state === "done"
      ? {
          result: {
            added: detail.added,
            alreadyThere: detail.alreadyThere + detail.appliedAlready,
            notEntered: mergeCounts(detail.notEntered, detail.appliedNotEntered),
          },
        }
      : {}),
    ...(job.reason === undefined ? {} : { reason: job.reason }),
  };
  return view;
});

/**
 * Reads a file and says what it would add, changing nothing of the person's records (ADR 0014 decision 7). The file is
 * read once; the records that would be added are kept in the private store in chunks, so the restore reads a chunk at a
 * time. The same id with the same file is the same preview. A file with a record that does not read is refused whole.
 */
export const previewImport = Effect.fn("Data.previewImport")(function* (
  owner: string,
  id: string,
  text: string,
) {
  const store = yield* DataStore;
  const blobs = yield* Blobs;
  const now = yield* Clock.currentTimeMillis;
  const bytes = encoder.encode(text);
  if (bytes.length > PREVIEW_MAX_BYTES)
    return yield* new ImportTooLarge({
      message: `a file over ${PREVIEW_MAX_BYTES} bytes is more than a preview reads in one request`,
    });
  const digest = yield* sha256Hex(bytes);
  const known = yield* store.getJob(owner, id);
  if (known !== undefined) {
    const old = yield* restoreDetailOf(known);
    if (known.kind !== "import" || old.digest !== digest)
      return yield* new ImportConflict({
        message: `the id ${id} holds another file`,
        reason: "id",
      });
    return yield* importView(known);
  }
  const format = decodeFormat(text);
  if (Result.isFailure(format))
    return yield* new ImportInvalid({ message: "the file is not JSON", reason: "unreadable" });
  if (format.success.format !== BUNDLE_FORMAT)
    return yield* new ImportInvalid({
      message: `the file is not ${BUNDLE_FORMAT}: another format or another version`,
      reason: "format",
    });
  const bundle = decodeBundle(text);
  if (Result.isFailure(bundle))
    return yield* new ImportInvalid({
      message: "the file's records do not read",
      reason: "unreadable",
    });
  const restored: Array<RestoredFact> = [];
  for (const event of bundle.success.events) {
    const fact = factOfCloudEvent(event, bundle.success.owner, owner);
    if (Result.isFailure(fact))
      return yield* new ImportInvalid({ message: fact.failure, reason: "unreadable" });
    restored.push(fact.success);
  }
  const basis = yield* basisOf(owner, restored);
  const plan = planRestore(restored, basis);
  if (Result.isFailure(plan))
    return yield* new ImportInvalid({ message: plan.failure, reason: "unreadable" });
  const { verdicts } = plan.success;
  const days = bundle.success.events
    .map((event) => event.nabomoccurredat)
    .filter((day): day is string => day !== undefined)
    .toSorted();
  const first = days[0];
  const last = days.at(-1);
  const toAdd = bundle.success.events.filter((_, at) => verdicts[at] === "add");
  const chunks = Math.ceil(toAdd.length / RESTORE_CHUNK);
  const prefix = prefixOf("import", owner, id);
  for (let n = 0; n < chunks; n += 1) {
    // failure-policy: the events were just decoded with this Schema, so one that does not encode is a bug
    const chunk = yield* Effect.orDie(
      encodeChunk(toAdd.slice(n * RESTORE_CHUNK, (n + 1) * RESTORE_CHUNK)),
    );
    const chunkBytes = encoder.encode(chunk);
    yield* blobs.put(`${prefix}chunk-${n}.json`, chunkBytes, {
      sha256: yield* sha256Hex(chunkBytes),
      contentType: "application/json",
    });
  }
  const left = restored.flatMap((_, at) => {
    const verdict = verdicts[at];
    return verdict === undefined || verdict === "add" || verdict === "already" ? [] : [verdict];
  });
  const job = yield* store.createJob({
    owner,
    id,
    kind: "import",
    state: "previewed",
    reason: undefined,
    createdAt: now,
    expiresAt: now + Duration.toMillis(SEVEN_DAYS),
    detail: yield* encodeDetail({
      digest,
      bundleOwner: bundle.success.owner,
      exportedAt: bundle.success.exportedAt,
      ...(first === undefined || last === undefined ? {} : { range: { from: first, to: last } }),
      adds: countAdds(restored, verdicts),
      alreadyThere: verdicts.filter((verdict) => verdict === "already").length,
      notEntered: countsOf(left),
      chunks,
      cursor: 0,
      added: 0,
      appliedAlready: 0,
      appliedNotEntered: [],
    }),
  });
  return yield* importView(job);
});

export const findImport = Effect.fn("Data.findImport")(function* (owner: string, id: string) {
  const store = yield* DataStore;
  const now = yield* Clock.currentTimeMillis;
  const job = yield* store.getJob(owner, id);
  if (job === undefined || job.kind !== "import" || job.expiresAt <= now || job.state === "closed")
    return yield* new ImportNotFound({
      message: `you have no file ${id} to restore, or its preview was closed`,
    });
  return job;
});

/**
 * Asks for the restore of a previewed file. It is applied only with the preview's confirmation number; a file of
 * another account only with the person's confirmation; and only one restore of a person is under way at a time. Asking
 * again for one that is applying or done is the same restore. The steps are the durable runner's.
 */
export const applyImport = Effect.fn("Data.applyImport")(function* (
  owner: string,
  input: {
    readonly id: string;
    readonly planDigest: string;
    readonly confirmOtherAccount?: boolean | undefined;
    readonly today: string;
  },
) {
  const store = yield* DataStore;
  const starter = yield* JobStarter;
  yield* checkToday(yield* DayStarts, owner, input.today);
  const job = yield* findImport(owner, input.id);
  const detail = yield* restoreDetailOf(job);
  if (detail.digest !== input.planDigest)
    return yield* new ImportConflict({
      message: "the confirmation number is not the one this file's preview gave",
      reason: "digest",
    });
  if (job.state === "applying" || job.state === "done") return yield* importView(job);
  if (detail.bundleOwner !== owner && input.confirmOtherAccount !== true)
    return yield* new InputInvalid({
      message: "the file was made by another account: confirm that it is added to your records",
      field: "/confirmOtherAccount",
    });
  const busy = yield* store.jobsOf(owner, "import", ["applying"]);
  if (busy.length > 0)
    return yield* new ImportConflict({
      message: "another restore of yours is under way: wait for it to end",
      reason: "busy",
    });
  const applying: JobRow = {
    ...job,
    state: "applying",
    detail: yield* encodeDetail({ ...detail, today: input.today }),
  };
  yield* store.saveJob(applying);
  yield* starter.start({ owner, id: job.id, kind: "import" });
  return yield* importView(applying);
});

/** Closes a preview that was not applied, and takes its files away. */
export const closeImport = Effect.fn("Data.closeImport")(function* (owner: string, id: string) {
  const store = yield* DataStore;
  const blobs = yield* Blobs;
  const job = yield* findImport(owner, id);
  if (job.state === "applying")
    return yield* new ImportConflict({
      message: "this file is being restored: it cannot be closed",
      reason: "busy",
    });
  for (const key of yield* blobs.list(prefixOf("import", owner, id))) yield* blobs.delete(key);
  yield* store.saveJob({ ...job, state: "closed" });
  return { id };
});

/**
 * One step of a restore: a chunk of the records to add, planned again against what the account holds now (a record that
 * no longer fits is left out), written under a key of its own so that a step run twice is written once. After the last
 * chunk the restore is written as a fact of the journal. Returns whether more remain.
 */
export const advanceImport = Effect.fn("Data.advanceImport")(function* (job: JobRow) {
  const store = yield* DataStore;
  const blobs = yield* Blobs;
  const detail = yield* restoreDetailOf(job);
  const prefix = prefixOf("import", job.owner, job.id);
  if (detail.cursor < detail.chunks) {
    const file = yield* blobs.get(`${prefix}chunk-${detail.cursor}.json`);
    if (file === undefined) {
      yield* store.saveJob({ ...job, state: "failed", reason: "a file of the preview is gone" });
      return false;
    }
    const text = yield* Effect.tryPromise({
      try: () => new Response(file.body).text(),
      catch: (error) =>
        new StoreFailed({
          message: `read a file of the preview: ${error instanceof Error ? error.message : String(error)}`,
        }),
    });
    const events = yield* decodeChunk(text);
    const restored: Array<RestoredFact> = [];
    for (const event of events) {
      const fact = factOfCloudEvent(event, detail.bundleOwner, job.owner);
      if (Result.isFailure(fact)) {
        yield* store.saveJob({ ...job, state: "failed", reason: fact.failure });
        return false;
      }
      restored.push(fact.success);
    }
    const basis = yield* basisOf(job.owner, restored);
    const plan = planRestore(restored, basis);
    if (Result.isFailure(plan)) {
      yield* store.saveJob({ ...job, state: "failed", reason: plan.failure });
      return false;
    }
    const { verdicts } = plan.success;
    const add = restored.filter((_, at) => verdicts[at] === "add");
    if (add.length > 0) {
      yield* store.saveJob({
        ...job,
        detail: yield* encodeDetail({
          ...detail,
          inflight: { cursor: detail.cursor, adds: add.length },
        }),
      });
      yield* store.restore({ owner: job.owner, key: stepKey(job.id, detail.cursor), facts: add });
    }
    const left: Array<RestoreReason> = verdicts.flatMap((verdict) =>
      verdict === "add" || verdict === "already" ? [] : [verdict],
    );
    // a step that crashed after its write: its records now read as already there, but they were added by it
    const recovered =
      detail.inflight?.cursor === detail.cursor && add.length === 0 ? detail.inflight.adds : 0;
    const { inflight: _written, ...rest } = detail;
    yield* store.saveJob({
      ...job,
      detail: yield* encodeDetail({
        ...rest,
        cursor: detail.cursor + 1,
        added: detail.added + add.length + recovered,
        appliedAlready:
          detail.appliedAlready + verdicts.filter((each) => each === "already").length - recovered,
        appliedNotEntered: mergeCounts(detail.appliedNotEntered, countsOf(left)),
      }),
    });
    return true;
  }
  yield* store.recordImport({
    owner: job.owner,
    key: stepKey(job.id, detail.chunks),
    day: detail.today ?? detail.exportedAt.slice(0, 10),
    importId: job.id,
    bundleOwner: detail.bundleOwner,
    exportedAt: detail.exportedAt,
    added: detail.added,
    alreadyThere: detail.alreadyThere + detail.appliedAlready,
    notEntered:
      detail.notEntered.reduce((sum, each) => sum + each.count, 0) +
      detail.appliedNotEntered.reduce((sum, each) => sum + each.count, 0),
  });
  for (const key of yield* blobs.list(prefix)) yield* blobs.delete(key);
  yield* store.saveJob({ ...job, state: "done" });
  return false;
});
