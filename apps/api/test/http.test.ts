import {
  CONTRACT_VERSION,
  MIN_CLIENT_CONTRACT,
  TrialSpec,
  encodeCursor,
  parseQuery,
} from "@nabom/contract";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { startApi, type StartedApi } from "../../../tools/test-support/api.ts";

let api: StartedApi;

const ROWS = [
  ["tri_a", "산책", "2026-11-09", "open"],
  ["tri_b", "책 읽기", "2026-11-10", "open"],
  ["tri_c", "청소", "2026-11-11", "done"],
  ["tri_d", "장보기", "2026-11-12", "open"],
  ["tri_e", "빨래", "2026-11-13", "open"],
  ["tri_f", "운동", "2026-11-14", "open"],
] as const;

beforeAll(async () => {
  api = await startApi();
  await api.db.batch(
    ROWS.map(([id, name, on, status]) =>
      api.db
        .prepare('INSERT INTO trial_items (id, name, "on", status) VALUES (?, ?, ?, ?)')
        .bind(id, name, on, status),
    ),
  );
});

afterAll(async () => {
  await api.close();
});

const query = (body: unknown, search = "", contentType = "application/json") =>
  fetch(`${api.url}/v1/trial-items${search}`, {
    method: "QUERY",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("status", () => {
  test("app.status.01: GET /v1/status answers 200 with the atip envelope", async () => {
    const response = await fetch(`${api.url}/v1/status`);
    const body = await response.json<Body>();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      data: {
        service: "nabom-log",
        build: "test",
        contract: CONTRACT_VERSION,
        minClient: MIN_CLIENT_CONTRACT,
      },
      meta: { schemaVersion: "1.0" },
    });
    expect(body.meta.requestId).toMatch(/^req_/);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("app.status.03: an app newer than the server (it was rolled back) is told to wait and nothing is run, and an older one the server reads is served", async () => {
    const ahead = await fetch(`${api.url}/v1/status`, {
      headers: { "nabom-contract": String(CONTRACT_VERSION + 1) },
    });
    const body = await ahead.json<Body>();
    expect(ahead.status).toBe(503);
    expect(body.error).toMatchObject({ code: "STORE_UNAVAILABLE", retryable: true });
    expect(ahead.headers.get("retry-after")).not.toBeNull();
    const same = await fetch(`${api.url}/v1/status`, {
      headers: { "nabom-contract": String(CONTRACT_VERSION) },
    });
    expect(same.status).toBe(200);
  });

  test("app.status.02: a path that does not exist is a 404 error envelope", async () => {
    const response = await fetch(`${api.url}/v1/nope`);
    const body = await response.json<Body>();
    expect(response.status).toBe(404);
    expect(body.ok).toBe(false);
    expect(body.error).toMatchObject({ code: "ROUTE_NOT_FOUND", retryable: false });
    expect(typeof body.error.message).toBe("string");
    expect(typeof body.error.hint).toBe("string");
    expect(body.meta.requestId).toMatch(/^req_/);
  });
});

describe("QUERY", () => {
  test("app.query.01: only the items that match the conditions come back", async () => {
    const response = await query({
      where: { status: "open", on: { $gte: "2026-11-10", $lte: "2026-11-13" } },
      sort: [{ field: "on", dir: "asc" }],
    });
    const body = await response.json<Body>();
    expect(response.status).toBe(200);
    expect(response.headers.get("accept-query")).toBe("application/json");
    expect(body.data.items.map((item: { id: string }) => item.id)).toEqual([
      "tri_b",
      "tri_d",
      "tri_e",
    ]);
    expect(body.data.nextCursor).toBeUndefined();
  });

  test("app.query.02: $regex is refused as QUERY_INVALID at its pointer", async () => {
    const response = await query({ where: { name: { $regex: "^산" } } });
    const body = await response.json<Body>();
    expect(response.status).toBe(422);
    expect(body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/name/$regex" });
  });

  test("app.query.03: a field the registry does not allow is refused with the allowed ones", async () => {
    const response = await query({ where: { title: "산책" } });
    const body = await response.json<Body>();
    expect(response.status).toBe(422);
    expect(body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/title" });
    expect(body.error.expected).toEqual(expect.arrayContaining(["name", "on", "status"]));
  });

  test("app.query.04: a body that is not JSON is 415 and says what is read", async () => {
    const response = await query("where=status", "", "text/plain");
    const body = await response.json<Body>();
    expect(response.status).toBe(415);
    expect(response.headers.get("accept-query")).toBe("application/json");
    expect(body.error.code).toBe("MEDIA_UNSUPPORTED");
  });

  test("app.query.05: limit and cursor are in the URL and the pages follow each other", async () => {
    const where = { status: "open" };
    const sort = [{ field: "on", dir: "asc" }];
    const seen: Array<string> = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const search = `?limit=2${cursor === undefined ? "" : `&cursor=${encodeURIComponent(cursor)}`}`;
      const body = await (await query({ where, sort }, search)).json<Body>();
      seen.push(...body.data.items.map((item: { id: string }) => item.id));
      cursor = body.data.nextCursor;
      if (cursor === undefined) break;
    }
    expect(seen).toEqual(["tri_a", "tri_b", "tri_d", "tri_e", "tri_f"]);
    const first = await (await query({ where, sort }, "?limit=2")).json<Body>();
    const other = await query(
      { where: { status: "done" }, sort },
      `?limit=2&cursor=${encodeURIComponent(first.data.nextCursor ?? "")}`,
    );
    expect(other.status).toBe(422);
    expect((await other.json<Body>()).error).toMatchObject({
      code: "QUERY_INVALID",
      field: "/cursor",
    });
    const inBody = await query({ where, limit: 2 });
    expect(inBody.status).toBe(400);
    expect((await inBody.json<Body>()).error.field).toBe("/limit");
    const cursorInBody = await query({ where, cursor: "x" });
    expect(cursorInBody.status).toBe(400);
    expect((await cursorInBody.json<Body>()).error.field).toBe("/cursor");
    // a cursor of this very query whose values do not fit its sort is refused, not a server error
    const parsed = parseQuery(TrialSpec.collections["trial-items"].query, { where, sort });
    if (Result.isFailure(parsed)) throw parsed.failure;
    const crafted = encodeCursor(parsed.success.digest, ["tri_x"]);
    const wrongLength = await query(
      { where, sort },
      `?limit=2&cursor=${encodeURIComponent(crafted)}`,
    );
    expect(wrongLength.status).toBe(422);
    expect((await wrongLength.json<Body>()).error).toMatchObject({
      code: "QUERY_INVALID",
      field: "/cursor",
    });
  });
});

/** The envelopes the API answers with, as loosely as the tests read them. */
interface Body {
  readonly ok: boolean;
  readonly data: {
    readonly service?: string;
    readonly build?: string;
    readonly items: ReadonlyArray<{ readonly id: string }>;
    readonly nextCursor?: string;
  };
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly hint: string;
    readonly retryable: boolean;
    readonly field?: string;
    readonly expected?: ReadonlyArray<string>;
  };
  readonly meta: { readonly requestId: string; readonly schemaVersion: string };
}
