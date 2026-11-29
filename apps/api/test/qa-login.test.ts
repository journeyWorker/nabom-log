import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { StartedApi } from "../../../tools/test-support/api.ts";
import { startApi } from "../../../tools/test-support/api.ts";
import { uuid7 } from "./support.ts";

let api: StartedApi;
beforeAll(async () => {
  api = await startApi({ qa: true });
});
afterAll(async () => {
  await api.close();
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${api.url}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** The cookie a sign-in answer sets, as a request carries it. */
const cookieOf = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");

const whoami = async (cookie: string) => {
  const response = await fetch(`${api.url}/v1/whoami`, { headers: { cookie } });
  return {
    status: response.status,
    body: await response.json<{ data?: { name: string; operator?: boolean } }>(),
  };
};

describe("the test sign-in of the dev Worker", () => {
  test("each test account signs in with a session the app accepts, and the operator's one is an operator", async () => {
    const answers: Record<string, { name: string; operator: unknown }> = {};
    for (const persona of ["ttottungi", "journey", "empty"]) {
      const response = await post("/api/qa/login", { persona });
      expect(response.status, persona).toBe(200);
      const who = await whoami(cookieOf(response));
      expect(who.status, persona).toBe(200);
      answers[persona] = { name: who.body.data?.name ?? "", operator: who.body.data?.operator };
    }
    expect(answers["ttottungi"]?.name).toBe("qa 또뚱이");
    expect(answers["journey"]?.operator).toBe(true);
    expect(answers["ttottungi"]?.operator).not.toBe(true);
    // a person of the app like any other: it can write
    const cookie = cookieOf(await post("/api/qa/login", { persona: "ttottungi" }));
    const made = await fetch(`${api.url}/v1/plan-items`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json", "idempotency-key": uuid7() },
      body: JSON.stringify({
        id: `itm_${uuid7()}`,
        title: "독서 모임 공지",
        placement: { kind: "date", on: new Date().toISOString().slice(0, 10) },
      }),
    });
    expect(made.status).toBe(200);
  });

  test("an unknown persona is refused, and an address that is not a test account cannot be made", async () => {
    expect((await post("/api/qa/login", { persona: "boss" })).status).toBe(400);
    expect((await post("/api/qa/login", {})).status).toBe(400);
    const direct = await post("/api/auth/sign-up/email", {
      email: "someone@example.com",
      name: "x",
      password: "qa-nabom-log-dev",
    });
    expect(direct.ok).toBe(false);
  });

  test("an account made before the light hash, with a scrypt password, signs in all the same", async () => {
    expect((await post("/api/qa/login", { persona: "journey" })).status).toBe(200);
    await api.db
      .prepare(
        "UPDATE auth_account SET password = 'a1b2c3:d4e5f6' WHERE provider_id = 'credential' AND user_id = (SELECT id FROM auth_user WHERE email = 'qa-journey@qa.nabom.test')",
      )
      .run();
    const again = await post("/api/qa/login", { persona: "journey" });
    expect(again.status).toBe(200);
    expect((await whoami(cookieOf(again))).status).toBe(200);
  });

  test("a reset gives the next sign-in an empty account, and the old session ends", async () => {
    const first = cookieOf(await post("/api/qa/login", { persona: "empty" }));
    const before = await whoami(first);
    expect((await post("/api/qa/reset", { persona: "empty" })).status).toBe(200);
    expect((await whoami(first)).status).toBe(401);
    const second = await whoami(cookieOf(await post("/api/qa/login", { persona: "empty" })));
    expect(second.status).toBe(200);
    expect(second.body.data?.name).toBe("qa 빈 계정");
    // the account is a new one
    const ids = await api.db
      .prepare("SELECT count(*) AS n FROM auth_user WHERE email LIKE 'qa-empty%'")
      .first<{ n: number }>();
    expect(ids?.n).toBe(2);
    expect(before.status).toBe(200);
  });

  test("a request that names a moment is answered as of it, and one that does not is answered now", async () => {
    const cookie = cookieOf(await post("/api/qa/login", { persona: "ttottungi" }));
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
        body: JSON.stringify({ persona: "ttottungi" }),
      });
      expect(response.ok).toBe(false);
      const clock = await fetch(`${plain.url}/v1/status`, { headers: { "x-qa-now": "1" } });
      expect(clock.status).toBe(200);
    } finally {
      await plain.close();
    }
  });
});
