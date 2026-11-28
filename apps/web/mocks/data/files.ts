/**
 * The routes of the `data` plugin that carry a file, not JSON (`apps/api/src/edge-http/bundle-files.ts`): `POST /v1/imports?id=imp_…`
 * (the chosen bundle is the body, the answer is its preview) and `GET /v1/exports/{id}/bundle|calendar|someday` (a
 * ready export's files, to their owner). They answer as an envelope when they cannot.
 */
import { ExportNotFound, failureParts, ImportId } from "@nabom/contract";
import { calendarFiles } from "@nabom/domain";
import { Schema } from "effect";
import { delay, http, HttpResponse, type HttpHandler } from "msw";
import { todayOf } from "../../src/shared/lib/dates.ts";
import { failure, ok } from "../envelope.ts";
import { currentScenario } from "../scenario.ts";
import { Failed } from "../schedule.ts";
import { getState, save } from "../store.ts";
import { bundleOf, snapshotOf } from "./bundle.ts";
import { exportView, findExport } from "./exports.ts";
import { previewOf } from "./imports.ts";

const isImportId = Schema.is(ImportId);

/** What the scenario and the session do to a request before the route sees it. */
const gate = async (isWrite: boolean): Promise<Response | undefined> => {
  const scenario = currentScenario();
  if (scenario === "offline") return HttpResponse.error();
  if (scenario === "slow") await delay(1500);
  if (getState(todayOf()).session === "none")
    return failure({ code: "AUTH_REQUIRED", message: "sign in first" });
  if (scenario === "revoked")
    return failure({ code: "MEMBER_DENIED", message: "the invite was withdrawn" });
  if (isWrite && scenario === "unsupported")
    return failure({ code: "CLIENT_UNSUPPORTED", message: "this app is out of date" });
  return undefined;
};

const upload = async (request: Request): Promise<Response> => {
  const gated = await gate(true);
  if (gated !== undefined) return gated;
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return failure({ code: "MEDIA_UNSUPPORTED", message: "a bundle is sent as application/json" });
  const id = new URL(request.url).searchParams.get("id");
  if (id === null || !isImportId(id))
    return failure({
      code: "INPUT_INVALID",
      message: "the id of the file is imp_ and a UUIDv7, in the query",
      field: "/id",
    });
  try {
    const view = await previewOf(getState(todayOf()), id, await request.text());
    save();
    return ok(view);
  } catch (error) {
    if (error instanceof Failed) return failure(error.parts);
    throw error;
  }
};

const FILES = {
  bundle: { name: "nabom-log-export.json", type: "application/json; charset=utf-8" },
  calendar: { name: "nabom-log.ics", type: "text/calendar; charset=utf-8" },
  someday: { name: "nabom-log-someday.ics", type: "text/calendar; charset=utf-8" },
} as const;

const download =
  (file: keyof typeof FILES) =>
  async (context: { params: Record<string, unknown> }): Promise<Response> => {
    const gated = await gate(false);
    if (gated !== undefined) return gated;
    const state = getState(todayOf());
    try {
      const row = findExport(state, String(context.params["id"]));
      if (exportView(state, row).state !== "ready")
        throw new Failed(
          failureParts(
            new ExportNotFound({ message: `the export ${row.id} is not ready to be received` }),
          ),
        );
      const body =
        file === "bundle"
          ? await bundleOf(state, row.createdAt)
          : calendarFiles(snapshotOf(state).schedule, row.createdAt)[file];
      return new HttpResponse(body, {
        headers: {
          "content-type": FILES[file].type,
          "content-disposition": `attachment; filename="${FILES[file].name}"`,
          "cache-control": "private, no-store",
        },
      });
    } catch (error) {
      if (error instanceof Failed) return failure(error.parts);
      throw error;
    }
  };

export const dataFileHandlers: ReadonlyArray<HttpHandler> = [
  http.post("*/v1/imports", ({ request }) => upload(request)),
  http.get("*/v1/exports/:id/bundle", download("bundle")),
  http.get("*/v1/exports/:id/calendar", download("calendar")),
  http.get("*/v1/exports/:id/someday", download("someday")),
];
