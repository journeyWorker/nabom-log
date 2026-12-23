import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { handlers } from "../mocks/handlers.ts";
import { resetState, getState } from "../mocks/store.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/** The export and the restore on the mock server do what the server does: each test is something a person would notice. */
const server = setupServer(...handlers);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});

const today = todayOf();
const base = "http://localhost";

/** What the tests read of an envelope. */
interface Body {
  readonly data: {
    readonly id: string;
    readonly state: string;
    readonly events: number;
    readonly committed: boolean;
    readonly planDigest: string;
    readonly otherAccount: boolean;
    readonly adds: { readonly plans: number; readonly records: number };
    readonly alreadyThere: number;
    readonly notEntered: ReadonlyArray<{ readonly reason: string; readonly count: number }>;
    readonly progress: { readonly done: number; readonly total: number };
    readonly result: { readonly added: number };
  };
  readonly error: {
    readonly code: string;
    readonly field?: string;
    readonly details: { readonly reason: string };
  };
}

interface Answer {
  readonly status: number;
  readonly body: Body;
}

interface Bundle {
  readonly format: string;
  readonly owner: string;
  events: Array<{ readonly type: string; readonly id: string }>;
}

const send = async (method: string, path: string, body?: object): Promise<Answer> => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(method === "GET" ? {} : { "Idempotency-Key": uuidv7() }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as Body };
};

const text = (path: string) => fetch(`${base}${path}`).then((response) => response.text());

/** An export that is ready (the mock takes a few seconds; the test does not wait). */
const exported = async (): Promise<string> => {
  const id = newId("exp");
  await send("POST", "/v1/exports", { id });
  const row = getState(today).data.exports.find((each) => each.id === id);
  if (row !== undefined) row.readyAt = 0;
  return id;
};

const preview = async (
  file: string,
  id = newId("imp"),
): Promise<Answer & { readonly id: string }> => {
  const response = await fetch(`${base}/v1/imports?id=${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: file,
  });
  return { id, status: response.status, body: (await response.json()) as Body };
};

/** A restore that has had its steps. */
const restored = async (id: string, digest: string, confirm?: boolean): Promise<Answer> => {
  const applied = await send("POST", `/v1/imports/${id}/apply`, {
    planDigest: digest,
    today,
    ...(confirm === undefined ? {} : { confirmOtherAccount: confirm }),
  });
  const row = getState(today).data.imports.find((each) => each.id === id);
  if (row !== undefined && row.startedAt !== undefined) row.startedAt = 0;
  return applied.status === 200 ? send("GET", `/v1/imports/${id}`) : applied;
};

const byId = <Row extends { readonly id: string }>(rows: ReadonlyArray<Row>) =>
  rows.toSorted((a, b) => (a.id < b.id ? -1 : 1));

const rowsOf = () => {
  const state = getState(today);
  return {
    items: byId(state.items),
    series: byId(state.series),
    routines: byId(state.routine.routines),
    rests: state.routine.rests.toSorted((a, b) =>
      a.restId + a.routineId < b.restId + b.routineId ? -1 : 1,
    ),
    stickers: byId(state.routine.stickers),
    emotions: byId(state.record.emotions),
    days: state.record.days.toSorted((a, b) => (a.day < b.day ? -1 : 1)),
    photos: byId(state.record.photos),
  };
};

/** Runs `body` with the mock server in a scenario (it is kept in `localStorage`, which a test has none of). */
const inScenario = async (name: string, body: () => Promise<void>): Promise<void> => {
  const kept = new Map<string, string>([["nabom.mock.scenario", name]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  try {
    await body();
  } finally {
    vi.unstubAllGlobals();
  }
};

beforeEach(() => {
  resetState(today);
});

describe("an export", () => {
  test("is pending, then can be received, and one id is one export", async () => {
    const id = newId("exp");
    const first = await send("POST", "/v1/exports", { id });
    expect(first.body.data.state).toBe("pending");
    expect((await send("POST", "/v1/exports", { id })).body.data.id).toBe(id);
    expect(getState(today).data.exports).toHaveLength(1);
    const row = getState(today).data.exports[0];
    if (row !== undefined) row.readyAt = 0;
    const ready = await send("GET", `/v1/exports/${id}`);
    expect(ready.body.data.state).toBe("ready");
    expect(ready.body.data.events).toBeGreaterThan(0);
  });

  test("that could not be made says so", async () => {
    await inScenario("export-failed", async () => {
      const id = await exported();
      expect((await send("GET", `/v1/exports/${id}`)).body.data.state).toBe("failed");
    });
  });

  test("older than seven days is not opened", async () => {
    const id = await exported();
    const row = getState(today).data.exports[0];
    if (row !== undefined) row.createdAt -= 8 * 24 * 60 * 60 * 1000;
    const answer = await send("GET", `/v1/exports/${id}`);
    expect(answer.status).toBe(404);
    expect(answer.body.error.code).toBe("EXPORT_NOT_FOUND");
    expect((await fetch(`${base}/v1/exports/${id}/bundle`)).status).toBe(404);
  });

  test("a bundle that is not ready cannot be received", async () => {
    const id = newId("exp");
    await send("POST", "/v1/exports", { id });
    expect((await fetch(`${base}/v1/exports/${id}/bundle`)).status).toBe(404);
  });

  test("has the postponement chain, the other changes, and no name or email", async () => {
    const bundle = JSON.parse(await text(`/v1/exports/${await exported()}/bundle`)) as Bundle;
    expect(bundle.format).toBe("nabom-log/export/1");
    expect(bundle.owner).toBe("usr_seed001");
    const types = bundle.events.map((event) => event.type);
    expect(types).toContain("schedule/ItemMoved");
    expect(types).toContain("record/DiarySaved");
    expect(JSON.stringify(bundle)).not.toMatch(/@example\.com|사용자 A/);
  });

  test("gives the calendar files: the plans with a day, and the someday ones apart", async () => {
    const id = await exported();
    const calendar = await text(`/v1/exports/${id}/calendar`);
    const someday = await text(`/v1/exports/${id}/someday`);
    expect(calendar).toContain("BEGIN:VCALENDAR");
    expect(calendar).toContain("RRULE:FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1");
    expect(calendar).not.toContain("STATUS:CANCELLED");
    expect(someday).toContain("사진 앨범 만들기");
    expect(calendar).not.toContain("사진 앨범 만들기");
  });
});

describe("a restore", () => {
  test("of an exported file into an empty account makes the same records", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    const before = rowsOf();
    resetState(today, true);
    expect(getState(today).items).toHaveLength(0);
    const shown = await preview(file);
    expect(shown.body.data.committed).toBe(false);
    expect(shown.body.data.adds.plans).toBeGreaterThan(0);
    // the preview changed nothing
    expect(getState(today).items).toHaveLength(0);
    const done = await restored(shown.id, shown.body.data.planDigest);
    expect(done.body.data.state).toBe("done");
    expect(done.body.data.result.added).toBe(shown.body.data.adds.records);
    expect(rowsOf()).toEqual(before);
  });

  test("of the same file again adds nothing: every record is already there", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    const shown = await preview(file);
    expect(shown.body.data.adds.records).toBe(0);
    expect(shown.body.data.alreadyThere).toBeGreaterThan(0);
    expect(shown.body.data.notEntered).toEqual([]);
  });

  test("leaves out what does not fit the records there now, counted by reason, and writes over nothing", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    const bundle = JSON.parse(file) as Bundle;
    // the same plan, written again under another event: it would make a plan that exists
    const first = bundle.events.find((event) => event.type === "schedule/ItemAdded");
    expect(first).toBeDefined();
    bundle.events = first === undefined ? [] : [{ ...first, id: uuidv7() }];
    const before = rowsOf();
    const shown = await preview(JSON.stringify(bundle));
    expect(shown.body.data.adds.records).toBe(0);
    expect(shown.body.data.notEntered).toEqual([{ reason: "subject-exists", count: 1 }]);
    await restored(shown.id, shown.body.data.planDigest);
    expect(rowsOf()).toEqual(before);
  });

  test("of a file from another account needs the person's confirmation", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    resetState(today, true);
    await inScenario("import-other-account", async () => {
      const shown = await preview(file);
      expect(shown.body.data.otherAccount).toBe(true);
      const refused = await send("POST", `/v1/imports/${shown.id}/apply`, {
        planDigest: shown.body.data.planDigest,
        today,
      });
      expect(refused.status).toBe(400);
      expect(refused.body.error.field).toBe("/confirmOtherAccount");
      expect(getState(today).items).toHaveLength(0);
      expect((await restored(shown.id, shown.body.data.planDigest, true)).body.data.state).toBe(
        "done",
      );
    });
  });

  test("is applied only with the confirmation number the preview gave", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    resetState(today, true);
    const shown = await preview(file);
    const wrong = await send("POST", `/v1/imports/${shown.id}/apply`, {
      planDigest: "0".repeat(64),
      today,
    });
    expect(wrong.status).toBe(409);
    expect(wrong.body.error).toMatchObject({
      code: "IMPORT_CONFLICT",
      details: { reason: "digest" },
    });
    expect(getState(today).items).toHaveLength(0);
  });

  test("of a preview that was closed is refused, and a closed one changes nothing", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    resetState(today, true);
    const shown = await preview(file);
    expect((await send("DELETE", `/v1/imports/${shown.id}`)).status).toBe(200);
    const late = await send("POST", `/v1/imports/${shown.id}/apply`, {
      planDigest: shown.body.data.planDigest,
      today,
    });
    expect(late.status).toBe(404);
    expect(late.body.error.code).toBe("IMPORT_NOT_FOUND");
    expect(getState(today).items).toHaveLength(0);
  });

  test("shows its progress as a count and goes on until it is done", async () => {
    const file = await text(`/v1/exports/${await exported()}/bundle`);
    resetState(today, true);
    const shown = await preview(file);
    const applying = await send("POST", `/v1/imports/${shown.id}/apply`, {
      planDigest: shown.body.data.planDigest,
      today,
    });
    expect(applying.body.data.state).toBe("applying");
    expect(applying.body.data.progress.total).toBeGreaterThan(1);
    expect(
      await send("POST", `/v1/imports/${shown.id}/apply`, {
        planDigest: shown.body.data.planDigest,
        today,
      }).then((answer) => answer.body.data.state),
    ).toBe("applying");
  });
});

describe("a file that is not a bundle of this app", () => {
  const refused = async (file: string) => {
    const before = rowsOf();
    const answer = await preview(file);
    expect(rowsOf()).toEqual(before);
    expect(getState(today).data.imports).toHaveLength(0);
    return answer;
  };

  test("another format or version is refused with its reason and nothing is kept", async () => {
    const answer = await refused(JSON.stringify({ format: "nabom-log/export/2", events: [] }));
    expect(answer.status).toBe(422);
    expect(answer.body.error).toMatchObject({
      code: "IMPORT_INVALID",
      details: { reason: "format" },
    });
  });

  test("a file that cannot be read is refused with its reason and nothing is kept", async () => {
    const answer = await refused("not json at all");
    expect(answer.status).toBe(422);
    expect(answer.body.error).toMatchObject({
      code: "IMPORT_INVALID",
      details: { reason: "unreadable" },
    });
  });

  test("a prototype's backup is not read", async () => {
    const answer = await refused(JSON.stringify({ entries: [{ title: "a" }] }));
    expect(answer.body.error.details.reason).toBe("format");
  });

  test("one that is too large is refused", async () => {
    const answer = await refused(
      JSON.stringify({ format: "nabom-log/export/1", pad: "x".repeat(1_600_000) }),
    );
    expect(answer.status).toBe(413);
    expect(answer.body.error.code).toBe("IMPORT_TOO_LARGE");
  });
});
