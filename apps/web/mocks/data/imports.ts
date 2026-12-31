/**
 * A file's preview and its restore on the mock server (ADR 0014 decision 7 and 9). The preview is made once from the
 * file (`previewOf`: nothing of the account changes); the records to add wait apart; applying it asks for the restore,
 * which takes a step for each 25 records and writes at its end (`advanceImports`, run whenever the import is read and by
 * a timer, so a restore goes on with the app closed).
 */
import {
  DataSpec,
  failureParts,
  type Import,
  ImportConflict,
  ImportInvalid,
  ImportNotFound,
  ImportTooLarge,
} from "@nabom/contract";
import { countAdds, type CloudEvent } from "@nabom/domain";
import { Result } from "effect";
import { todayOf } from "../../src/shared/lib/dates.ts";
import { implement, type Implementation } from "../outcome.ts";
import { currentScenario } from "../scenario.ts";
import { Failed } from "../schedule.ts";
import { getState, save } from "../store.ts";
import type { MockState } from "../types.ts";
import { OWNER } from "./journal.ts";
import { chunkText, countsOf, eventsOfChunk, foldInto, planOf, readBundle } from "./restore.ts";
import type { ImportRow } from "./state.ts";

/** A preview is kept seven days. */
export const PREVIEW_KEPT_MS = 7 * 24 * 60 * 60 * 1000;
/** The largest file a preview reads in one request (the server's `PREVIEW_MAX_BYTES`). */
export const PREVIEW_MAX_BYTES = 1_500_000;
/** Records a step of a restore writes (the server's `RESTORE_CHUNK`). */
export const RESTORE_CHUNK = 25;
/** How long a step takes on the mock. */
export const RESTORE_STEP_MS = 700;

/** The records to add are kept apart from the state: a file can be large and `localStorage` has one key for the state. */
const chunks = new Map<string, string>();
const chunkKey = (id: string): string => `nabom.mock.import.${id}`;
const hasStorage = (): boolean => typeof localStorage !== "undefined";

const keepChunk = (id: string, text: string): void => {
  chunks.set(id, text);
  try {
    if (hasStorage()) localStorage.setItem(chunkKey(id), text);
  } catch (error) {
    // the file is larger than `localStorage` keeps: it stays in memory, which a reload loses
    if (!(error instanceof DOMException && error.name === "QuotaExceededError"))
      console.error("the mock could not keep the records of a preview", error);
  }
};
const findChunk = (id: string): string | undefined =>
  chunks.get(id) ?? (hasStorage() ? (localStorage.getItem(chunkKey(id)) ?? undefined) : undefined);
const dropChunk = (id: string): void => {
  chunks.delete(id);
  if (hasStorage()) localStorage.removeItem(chunkKey(id));
};

const stepsDone = (row: ImportRow): number =>
  Math.min(row.chunks, Math.floor((Date.now() - (row.startedAt ?? Date.now())) / RESTORE_STEP_MS));

const mergeCounts = (
  a: ReadonlyArray<{ reason: string; count: number }>,
  b: ReadonlyArray<{ reason: string; count: number }>,
): Array<{ reason: string; count: number }> => {
  const counts = new Map<string, number>();
  for (const each of [...a, ...b])
    counts.set(each.reason, (counts.get(each.reason) ?? 0) + each.count);
  return [...counts]
    .toSorted(([x], [y]) => (x < y ? -1 : 1))
    .map(([reason, count]) => ({ reason, count }));
};

/** The restore ends: the records that still fit are written (a record that no longer fits is left out), or it stops, in the scenario that says so. */
const finish = (state: MockState, row: ImportRow): void => {
  const text = findChunk(row.id);
  if (currentScenario() === "import-failed" || text === undefined) {
    row.state = "failed";
    row.reason = "a file of the preview is gone";
    return;
  }
  const plan = planOf(state, eventsOfChunk(text), row.bundleOwner, row.today ?? todayOf());
  if (Result.isFailure(plan)) {
    row.state = "failed";
    row.reason = plan.failure;
    return;
  }
  const { restored, verdicts } = plan.success;
  foldInto(
    state,
    restored.filter((_, at) => verdicts[at] === "add"),
  );
  row.applied = {
    added: verdicts.filter((verdict) => verdict === "add").length,
    alreadyThere: verdicts.filter((verdict) => verdict === "already").length,
    notEntered: countsOf(verdicts),
  };
  row.state = "done";
  dropChunk(row.id);
};

/** Takes the restores that have had their steps to their end. */
export const advanceImports = (state: MockState): void => {
  for (const row of state.data.imports)
    if (row.state === "applying" && stepsDone(row) >= row.chunks) {
      finish(state, row);
      save();
    }
};

export const importView = (state: MockState, row: ImportRow): Import => {
  advanceImports(state);
  const alive = row.state === "applying" || row.state === "done";
  return {
    id: row.id,
    state: row.state,
    planDigest: row.planDigest,
    committed: row.state !== "previewed" && row.state !== "closed",
    otherAccount: row.bundleOwner !== OWNER || currentScenario() === "import-other-account",
    exportedAt: row.exportedAt,
    ...(row.range === undefined ? {} : { range: row.range }),
    adds: row.adds,
    alreadyThere: row.alreadyThere,
    notEntered: row.notEntered,
    expiresAt: row.expiresAt,
    ...(alive
      ? {
          progress: {
            done: row.state === "done" ? row.chunks : stepsDone(row),
            total: row.chunks,
          },
        }
      : {}),
    ...(row.state === "done" && row.applied !== undefined
      ? {
          result: {
            added: row.applied.added,
            alreadyThere: row.alreadyThere + row.applied.alreadyThere,
            notEntered: mergeCounts(row.notEntered, row.applied.notEntered),
          },
        }
      : {}),
    ...(row.reason === undefined ? {} : { reason: row.reason }),
  };
};

/** A preview that is open: closed and expired ones are the same answer as none. */
export const findImport = (state: MockState, id: string): ImportRow => {
  const row = state.data.imports.find((each) => each.id === id);
  if (row === undefined || row.expiresAt <= Date.now() || row.state === "closed")
    throw new Failed(
      failureParts(
        new ImportNotFound({
          message: `you have no file ${id} to restore, or its preview was closed`,
        }),
      ),
    );
  return row;
};

const hex = (digest: ArrayBuffer): string =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Reads a file and says what it would add, changing nothing of the account. The same id with the same file is the same preview. */
export const previewOf = async (state: MockState, id: string, text: string): Promise<Import> => {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > PREVIEW_MAX_BYTES)
    throw new Failed(
      failureParts(
        new ImportTooLarge({
          message: `a file over ${PREVIEW_MAX_BYTES} bytes is more than a preview reads in one request`,
        }),
      ),
    );
  const digest = hex(await crypto.subtle.digest("SHA-256", bytes));
  const known = state.data.imports.find((each) => each.id === id);
  if (known !== undefined) {
    if (known.planDigest !== digest)
      throw new Failed(
        failureParts(
          new ImportConflict({ message: `the id ${id} holds another file`, reason: "id" }),
        ),
      );
    return importView(state, known);
  }
  const invalid = (message: string, reason: "format" | "unreadable") =>
    new Failed(failureParts(new ImportInvalid({ message, reason })));
  const bundle = readBundle(text);
  if (Result.isFailure(bundle))
    throw invalid(
      bundle.failure === "format"
        ? "the file is not nabom-log/export/1: another format or another version"
        : "the file is not JSON, or its records do not read",
      bundle.failure,
    );
  const plan = planOf(state, bundle.success.events, bundle.success.owner, todayOf());
  if (Result.isFailure(plan)) throw invalid(plan.failure, "unreadable");
  const { restored, verdicts } = plan.success;
  const days = bundle.success.events
    .flatMap((event) => (event.nabomoccurredat === undefined ? [] : [event.nabomoccurredat]))
    .toSorted();
  const first = days[0];
  const last = days.at(-1);
  const toAdd: ReadonlyArray<CloudEvent> = bundle.success.events.filter(
    (_, at) => verdicts[at] === "add",
  );
  keepChunk(id, chunkText(toAdd));
  const row: ImportRow = {
    id,
    state: "previewed",
    planDigest: digest,
    bundleOwner: bundle.success.owner,
    exportedAt: bundle.success.exportedAt,
    ...(first === undefined || last === undefined ? {} : { range: { from: first, to: last } }),
    adds: countAdds(restored, verdicts),
    alreadyThere: verdicts.filter((verdict) => verdict === "already").length,
    notEntered: countsOf(verdicts),
    chunks: Math.ceil(toAdd.length / RESTORE_CHUNK),
    expiresAt: Date.now() + PREVIEW_KEPT_MS,
  };
  state.data.imports.push(row);
  return importView(state, row);
};

const importOps = DataSpec.collections.imports.operations;

export const importImplementations: Readonly<Record<string, Implementation>> = {
  "imports.get": implement(importOps.get, (state, input) => ({
    data: importView(state, findImport(state, input.id)),
  })),
  "imports.apply": implement(importOps.apply, (state, input) => {
    const row = findImport(state, input.id);
    if (row.planDigest !== input.planDigest)
      throw new Failed(
        failureParts(
          new ImportConflict({
            message: "the confirmation number is not the one this file's preview gave",
            reason: "digest",
          }),
        ),
      );
    advanceImports(state);
    if (row.state === "applying" || row.state === "done") return { data: importView(state, row) };
    const other = row.bundleOwner !== OWNER || currentScenario() === "import-other-account";
    if (other && input.confirmOtherAccount !== true)
      throw new Failed({
        code: "INPUT_INVALID",
        message: "the file was made by another account: confirm that it is added to your records",
        field: "/confirmOtherAccount",
      });
    if (
      currentScenario() === "import-busy" ||
      state.data.imports.some((each) => each.state === "applying")
    )
      throw new Failed(
        failureParts(
          new ImportConflict({
            message: "another restore of yours is under way: wait for it to end",
            reason: "busy",
          }),
        ),
      );
    row.state = "applying";
    row.startedAt = Date.now();
    row.today = input.today;
    delete row.reason;
    // the server goes on with the app closed: the end is written by a timer too, not only when the import is read
    setTimeout(
      () => {
        advanceImports(getState(todayOf()));
        save();
      },
      row.chunks * RESTORE_STEP_MS + 50,
    );
    return { data: importView(state, row) };
  }),
  "imports.delete": implement(importOps.delete, (state, input) => {
    const row = findImport(state, input.id);
    advanceImports(state);
    if (row.state === "applying")
      throw new Failed(
        failureParts(
          new ImportConflict({
            message: "this file is being restored: it cannot be closed",
            reason: "busy",
          }),
        ),
      );
    row.state = "closed";
    dropChunk(row.id);
    return { data: { id: row.id } };
  }),
};
