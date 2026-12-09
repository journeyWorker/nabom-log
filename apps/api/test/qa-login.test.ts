import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { StartedApi } from "../../../tools/test-support/api.ts";
import { signInAs, startApi } from "../../../tools/test-support/api.ts";
import { uuid7 } from "./support.ts";

let api: StartedApi;
beforeAll(async () => {
  api = await startApi({ qa: true });
});
afterAll(async () => {
  await api.close();
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}, method = "POST") =>
  fetch(`${api.url}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** The cookie a sign-in answer sets, as a request carries it. */
const cookieOf = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");

const whoami = async (cookie: string, url = api.url) => {
  const response = await fetch(`${url}/v1/whoami`, { headers: { cookie } });
  return {
    status: response.status,
    body: await response.json<{
      data?: { id: string; name: string; email: string; operator?: boolean };
    }>(),
  };
};

describe("the test sign-in of the dev Worker", () => {
  const runs = "/api/qa/runs";
  const path = (runId: string, persona: string) => `${runs}/${runId}/personas/${persona}`;
  const login = (runId: string, persona: string) => post("/api/qa/login", { runId, persona });
  const finish = (runId: string, persona: string, cookie: string, ready = true) =>
    post(path(runId, persona), { ready }, { cookie }, "PATCH");
  const join = async (runId: string, persona: string) => {
    const joined = await post(path(runId, persona), {});
    expect(joined.status).toBe(201);
    return cookieOf(joined);
  };

  test("account.qa-run.01 — different runs keep separate data and earlier sessions", async () => {
    expect((await post(runs, { runId: "First", personas: ["empty"] })).status).toBe(201);
    const first = await join("first", "empty");
    const id = `itm_${uuid7()}`;
    const made = await post(
      "/v1/plan-items",
      {
        id,
        title: "only in first",
        placement: { kind: "date", on: new Date().toISOString().slice(0, 10) },
      },
      { cookie: first, "idempotency-key": uuid7() },
    );
    expect(made.status).toBe(200);
    expect((await finish("first", "empty", first)).status).toBe(204);
    expect((await post(runs, { runId: "second", personas: ["empty"] })).status).toBe(201);
    const second = await join("second", "empty");
    expect((await whoami(first)).body.data?.email).toBe("qa-empty+first@qa.nabom.test");
    expect((await whoami(second)).body.data?.email).toBe("qa-empty+second@qa.nabom.test");
    const read = async (cookie: string) => {
      const response = await post(
        "/v1/plan-items",
        { where: { on: { $gte: "2000-01-01" } } },
        { cookie },
        "QUERY",
      );
      expect(response.status).toBe(200);
      return (await response.json<{ data: { items: Array<{ id: string }> } }>()).data.items;
    };
    expect((await read(first)).map((item) => item.id)).toContain(id);
    expect(await read(second)).toEqual([]);
  });

  test("account.qa-run.02 — rejects invalid ids, outside addresses and competing reservations", async () => {
    for (const runId of [
      undefined,
      "",
      "a".repeat(33),
      "two words",
      "x@y.example",
      "x+y",
      "K",
      "a\n",
    ]) {
      expect((await post(runs, { runId, personas: ["ttottungi"] })).status).toBe(400);
    }
    const results = await Promise.all([
      post(runs, { runId: "Mixed-ID", personas: ["ttottungi"] }),
      post(runs, { runId: "mixed-id", personas: ["journey"] }),
    ]);
    expect(results.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409]);
    const selected = results[0]?.status === 201 ? "ttottungi" : "journey";
    const other = selected === "journey" ? "ttottungi" : "journey";
    expect((await post(path("mixed-id", selected), { email: "someone@example.com" })).status).toBe(
      400,
    );
    expect((await post(path("mixed-id", other), {})).status).toBe(404);
    expect(cookieOf(await post(path("unknown", selected), {}))).toBe("");
    expect(
      await api.db
        .prepare("SELECT id FROM auth_user WHERE email IN (?, ?, ?)")
        .bind(
          "someone@example.com",
          "qa-journey+mixed-id@qa.nabom.test",
          "qa-ttottungi+mixed-id@qa.nabom.test",
        )
        .first(),
    ).toBeNull();
  });

  test("account.qa-run.03 — only the registered dev operator gets the role, even before seeding", async () => {
    const runId = "roles";
    const personas = ["ttottungi", "journey", "empty"] as const;
    expect((await post(runs, { runId, personas })).status).toBe(201);
    for (const persona of personas) {
      const cookie = await join(runId, persona);
      const seedIdentity = await whoami(cookie);
      expect(seedIdentity.status, persona).toBe(200);
      expect(seedIdentity.body.data?.operator, persona).toBe(persona === "journey");
      expect((await finish(runId, persona, cookie)).status).toBe(204);
      const response = await login("ROLES", persona);
      expect(response.status, persona).toBe(200);
      expect((await whoami(cookieOf(response))).body.data?.id).toBe(seedIdentity.body.data?.id);
      if (persona === "journey") {
        await api.db
          .prepare("UPDATE auth_user SET email_verified = 0 WHERE email = ?")
          .bind("qa-journey+roles@qa.nabom.test")
          .run();
        expect((await whoami(cookieOf(response))).status).toBe(403);
      }
    }
    const unregistered = await signInAs(api.db, {
      id: "qa-imitation",
      email: "qa-journey+unregistered@qa.nabom.test",
    });
    expect((await whoami(unregistered)).status).toBe(403);
  });

  test("account.qa-run.06 — a rejected Better Auth sign-in returns only its public error code", async () => {
    const runId = "auth-refusal";
    expect((await post(runs, { runId, personas: ["empty"] })).status).toBe(201);
    const cookie = await join(runId, "empty");
    expect((await finish(runId, "empty", cookie)).status).toBe(204);
    await api.db
      .prepare(
        "UPDATE auth_account SET password = ? WHERE user_id = (SELECT id FROM auth_user WHERE email = ?)",
      )
      .bind("invalid-test-digest", `qa-empty+${runId}@qa.nabom.test`)
      .run();
    const refused = await login(runId, "empty");
    expect(refused.status).toBe(502);
    expect(await refused.json()).toEqual({ error: "QA_SIGN_IN_FAILED" });
    expect(cookieOf(refused)).toBe("");
  });

  test("account.qa-run.04 — sign-in never creates an account or opens an unfinished one", async () => {
    const runId = "unfinished";
    expect((await post(runs, { runId, personas: ["empty", "ttottungi"] })).status).toBe(201);
    expect((await post("/api/qa/login", { persona: "empty" })).status).toBe(400);
    expect((await post("/api/qa/reset", { persona: "empty" })).ok).toBe(false);
    const missing = await login("no-run", "empty");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "QA_PERSONA_NOT_FOUND" });
    const unselected = await login(runId, "journey");
    expect(unselected.status).toBe(404);
    expect(await unselected.json()).toEqual({ error: "QA_PERSONA_NOT_SELECTED" });
    expect(cookieOf(unselected)).toBe("");
    const before = await login(runId, "empty");
    expect(before.status).toBe(409);
    expect(await before.json()).toEqual({ error: "QA_PERSONA_NOT_READY" });
    expect(cookieOf(before)).toBe("");
    expect(
      await api.db
        .prepare("SELECT id FROM auth_user WHERE email = ?")
        .bind("qa-empty+unfinished@qa.nabom.test")
        .first(),
    ).toBeNull();
    const cookie = await join(runId, "empty");
    // The seed process stopped before reporting a result. A different session may not finish on its behalf.
    expect((await finish(runId, "empty", "")).status).toBe(403);
    expect((await login(runId, "empty")).status).toBe(409);
    const tt = await join(runId, "ttottungi");
    expect((await finish(runId, "empty", tt)).status).toBe(403);
    expect((await finish(runId, "ttottungi", tt, false)).status).toBe(204);
    expect((await finish(runId, "ttottungi", tt)).status).toBe(409);
    const failed = await login(runId, "ttottungi");
    expect(failed.status).toBe(409);
    expect(await failed.json()).toEqual({ error: "QA_PERSONA_FAILED" });
    expect(cookieOf(failed)).toBe("");
    expect((await finish(runId, "empty", cookie)).status).toBe(204);
    expect((await login(runId, "empty")).status).toBe(200);
  });

  test("a request that names a moment is answered as of it, and one that does not is answered now", async () => {
    const reserved = await post(runs, { runId: "clock", personas: ["ttottungi"] });
    expect(reserved.status).toBe(201);
    const cookie = await join("clock", "ttottungi");
    const threeWeeks = Date.now() - 21 * 24 * 60 * 60 * 1000;
    const day = new Date(threeWeeks).toISOString().slice(0, 10);
    const id = `rtn_${uuid7(threeWeeks)}`;
    // a routine is made today, and a sticker is for a day that has come: with the moment named, that day is "today"
    const routine = await fetch(`${api.url}/v1/routines`, {
      method: "POST",
      headers: {
        cookie,
        "content-type": "application/json",
        "idempotency-key": uuid7(threeWeeks),
        "x-qa-now": String(threeWeeks),
      },
      body: JSON.stringify({
        id,
        name: "책 읽기",
        color: "blue",
        days: [0, 1, 2, 3, 4, 5, 6],
        today: day,
      }),
    });
    expect(routine.status).toBe(200);
    const row = await api.db
      .prepare(
        "SELECT recorded_at AS at FROM journal WHERE type = 'routine/RoutineAdded' ORDER BY seq DESC LIMIT 1",
      )
      .first<{ at: number }>();
    expect(row?.at).toBe(threeWeeks);
    // a day three weeks ahead is a wrong clock without the header, and today with it
    const ahead = Date.now() + 21 * 24 * 60 * 60 * 1000;
    const aheadDay = new Date(ahead).toISOString().slice(0, 10);
    const send = (headers: Record<string, string>) =>
      fetch(`${api.url}/v1/routines`, {
        method: "POST",
        headers: {
          cookie,
          "content-type": "application/json",
          "idempotency-key": uuid7(),
          ...headers,
        },
        body: JSON.stringify({
          id: `rtn_${uuid7()}`,
          name: "늦게",
          color: "blue",
          days: [1],
          today: aheadDay,
        }),
      });
    expect((await send({})).status).toBe(400);
    expect((await send({ "x-qa-now": String(ahead) })).status).toBe(200);
  });

  test("the product's own app has no test sign-in", async () => {
    const plain = await startApi();
    try {
      const response = await fetch(`${plain.url}/api/qa/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: "plain", persona: "ttottungi" }),
      });
      expect(response.ok).toBe(false);
      const qaAddress = await signInAs(plain.db, {
        id: "plain-qa",
        email: "qa-journey+plain@qa.nabom.test",
      });
      const configured = await signInAs(plain.db, { id: "plain-ops", email: "boss@example.com" });
      expect((await whoami(qaAddress, plain.url)).status).toBe(403);
      expect((await whoami(configured, plain.url)).body.data?.operator).toBe(true);
      const clock = await fetch(`${plain.url}/v1/status`, { headers: { "x-qa-now": "1" } });
      expect(clock.status).toBe(200);
    } finally {
      await plain.close();
    }
  });
});
