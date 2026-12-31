/** `exports.create` and `exports.get` on the mock server: an export is `pending` a few seconds, then it can be received (the server takes a few steps). */
import { DataSpec, type Export, ExportNotFound, failureParts } from "@nabom/contract";
import { todayOf } from "../../src/shared/lib/dates.ts";
import { implement, type Implementation } from "../outcome.ts";
import { currentScenario } from "../scenario.ts";
import { Failed } from "../schedule.ts";
import type { MockState } from "../types.ts";
import { journalOf } from "./journal.ts";
import type { ExportRow } from "./state.ts";

/** A bundle is kept seven days, then it is not opened (ADR 0014 decision 5). */
export const EXPORT_KEPT_MS = 7 * 24 * 60 * 60 * 1000;
/** How long a build takes on the mock. */
export const EXPORT_BUILD_MS = 3000;

/** The export as a person reads it; a pending one that has had its time becomes ready (or fails, in the scenario that says so). */
export const exportView = (state: MockState, row: ExportRow): Export => {
  if (row.state === "pending" && Date.now() >= row.readyAt) {
    if (currentScenario() === "export-failed") {
      row.state = "failed";
      row.reason = "the payload of an event is not JSON";
    } else row.state = "ready";
  }
  return {
    id: row.id,
    state: row.state,
    createdAt: row.createdAt,
    ...(row.state === "ready"
      ? {
          expiresAt: row.createdAt + EXPORT_KEPT_MS,
          events: journalOf(state, row.createdAt, todayOf(new Date(row.createdAt))).length,
        }
      : {}),
    ...(row.reason === undefined ? {} : { reason: row.reason }),
  };
};

/** An export of the person that has not expired. */
export const findExport = (state: MockState, id: string): ExportRow => {
  const row = state.data.exports.find((each) => each.id === id);
  if (row === undefined || row.createdAt + EXPORT_KEPT_MS <= Date.now())
    throw new Failed(
      failureParts(new ExportNotFound({ message: `you have no export ${id}, or it has expired` })),
    );
  return row;
};

const exportOps = DataSpec.collections.exports.operations;

export const exportImplementations: Readonly<Record<string, Implementation>> = {
  "exports.create": implement(exportOps.create, (state, input) => {
    const known = state.data.exports.find((each) => each.id === input.id);
    if (known !== undefined) return { data: exportView(state, known) };
    const now = Date.now();
    const row: ExportRow = {
      id: input.id,
      state: "pending",
      createdAt: now,
      readyAt: now + EXPORT_BUILD_MS,
    };
    state.data.exports.push(row);
    return { data: exportView(state, row) };
  }),
  "exports.get": implement(exportOps.get, (state, input) => ({
    data: exportView(state, findExport(state, input.id)),
  })),
};
