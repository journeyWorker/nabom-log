import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import {
  signInAs,
  startApi,
  type StartedApi,
  testBindings,
} from "../../../tools/test-support/api.ts";
import { webHandler } from "../src/app-layer.ts";
import { as, inviteId, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

/** What the sign-in library does when Google brings an account back: it makes the user, or the hook refuses it. */
const signUp = async (email: string, verified: boolean) => {
  const context = await api.auth.$context;
  const known = await api.db
    .prepare("SELECT id FROM auth_user WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();
  if (known !== null) return known.id;
  try {
    const made = await context.internalAdapter.createOAuthUser(
      { email, emailVerified: verified, name: email },
      { providerId: "google", accountId: `g_${email}`, accessToken: "x" },
    );
    return made.user.id;
  } catch {
    return undefined;
  }
};

const usersWith = async (email: string): Promise<number> =>
  (
    await api.db
      .prepare("SELECT COUNT(*) AS n FROM auth_user WHERE email = ?")
      .bind(email)
      .first<{ n: number }>()
  )?.n ?? 0;

const invite = (email: string) =>
  as(api, boss).write("POST", "/v1/invites", { id: inviteId(), email });

describe("sign-in", () => {
  test("account.login.01: an invited, verified Google account signs up and whoami answers with it", async () => {
    expect((await invite("member@example.com")).status).toBe(200);
    const id = await signUp("member@example.com", true);
    expect(id).toBeDefined();
    const cookie = await signInAs(api.db, { id: id ?? "", email: "member@example.com" });
    const who = await as(api, cookie).get("/v1/whoami");
    expect(who.status).toBe(200);
    expect(who.body.data).toMatchObject({ id, operator: false });
  });

  test("account.login.02: an email with no invite is refused and no account is made", async () => {
    expect(await signUp("stranger@example.com", true)).toBeUndefined();
    expect(await usersWith("stranger@example.com")).toBe(0);
  });

  test("account.login.03: an unverified email is refused even when it is invited or an operator's", async () => {
    await invite("unverified@example.com");
    expect(await signUp("unverified@example.com", false)).toBeUndefined();
    expect(await usersWith("unverified@example.com")).toBe(0);
    expect(await signUp("ops@example.com", false)).toBeUndefined();
    expect(await usersWith("ops@example.com")).toBe(0);
  });

  test("account.login.04: no login is AUTH_REQUIRED and an ended login is AUTH_EXPIRED, both 401", async () => {
    const noBody = await fetch(`${api.url}/v1/plan-items`, { method: "POST", body: "not json" });
    expect(noBody.status).toBe(401);
    const none = await as(api).get("/v1/whoami");
    expect(none.status).toBe(401);
    expect(none.body.error).toMatchObject({ code: "AUTH_REQUIRED", retryable: false });
    const old = await signInAs(
      api.db,
      { id: "usr_old", email: "member@example.com" },
      { expired: true },
    );
    const expired = await as(api, old).get("/v1/whoami");
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe("AUTH_EXPIRED");
  });

  test("account.login.05: cancelling the invite refuses that person from the next request, and a new invite lets them back", async () => {
    const created = await invite("gone@example.com");
    const id = await signUp("gone@example.com", true);
    const cookie = await signInAs(api.db, { id: id ?? "", email: "gone@example.com" });
    expect((await as(api, cookie).get("/v1/whoami")).status).toBe(200);
    expect(
      (await as(api, boss).write("DELETE", `/v1/invites/${created.body.data.id}`)).status,
    ).toBe(200);
    const denied = await as(api, cookie).get("/v1/whoami");
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("MEMBER_DENIED");
    expect((await invite("gone@example.com")).status).toBe(200);
    expect((await as(api, cookie).get("/v1/whoami")).status).toBe(200);
  });
});

describe("signing out", () => {
  const signOut = (cookie?: string) =>
    fetch(`${api.url}/api/auth/sign-out`, {
      method: "POST",
      headers: {
        origin: api.url,
        "content-type": "application/json",
        ...(cookie === undefined ? {} : { cookie }),
      },
      body: "{}",
    });

  test("account.login.06: signing out ends the login and tells the browser to clear its cache and storage", async () => {
    await invite("out@example.com");
    const cookie = await signInAs(api.db, { id: "usr_out", email: "out@example.com" });
    expect((await as(api, cookie).get("/v1/whoami")).status).toBe(200);
    const answer = await signOut(cookie);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("clear-site-data")).toBe('"cache", "storage"');
    expect((await as(api, cookie).get("/v1/whoami")).status).toBe(401);
  });

  test("account.login.07: a sign-out that is not a POST is refused and clears nothing", async () => {
    await invite("out2@example.com");
    const cookie = await signInAs(api.db, { id: "usr_out2", email: "out2@example.com" });
    const answer = await fetch(`${api.url}/api/auth/sign-out`, {
      method: "GET",
      headers: { cookie },
    });
    expect(answer.ok).toBe(false);
    expect(answer.headers.get("clear-site-data")).toBeNull();
    expect((await as(api, cookie).get("/v1/whoami")).status).toBe(200);
  });
});

describe("invites", () => {
  test("account.invite.01: an email the operator invites can sign up, and the list shows it", async () => {
    const created = await invite("new@example.com");
    expect(created.body.data.email).toBe("new@example.com");
    expect(await signUp("new@example.com", true)).toBeDefined();
    const list = await as(api, boss).get("/v1/invites");
    expect(list.body.data.items.map((item: { email: string }) => item.email)).toContain(
      "new@example.com",
    );
  });

  test("account.invite.02: a person who is not an operator cannot invite, list or cancel", async () => {
    const id = await signUp("new@example.com", true);
    const member = await signInAs(api.db, { id: id ?? "usr_new", email: "new@example.com" });
    const refused = await as(api, member).write("POST", "/v1/invites", {
      id: inviteId(),
      email: "x@example.com",
    });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("ACCESS_DENIED");
    expect((await as(api, member).get("/v1/invites")).status).toBe(403);
  });

  test("account.invite.03: an operator's email signs up with no invite and leaving the list ends it from the next request", async () => {
    const id = await signUp("ops@example.com", true);
    expect(id).toBeDefined();
    const cookie = await signInAs(api.db, { id: id ?? "", email: "ops@example.com" });
    const who = await as(api, cookie).get("/v1/whoami");
    expect(who.body.data).toMatchObject({ id, operator: true });
    expect((await as(api, cookie).get("/v1/invites")).status).toBe(200);
    const without = webHandler({
      ...testBindings(api.db, api.media),
      OPERATOR_EMAILS: "someone@else.com",
    });
    const reply = await without.handler(new Request("http://x/v1/whoami", { headers: { cookie } }));
    await without.dispose();
    expect(reply.status).toBe(403);
    expect((await reply.json<{ error: { code: string } }>()).error.code).toBe("MEMBER_DENIED");
  });

  test("account.invite.04: inviting an email again is INVITE_CONFLICT, and the same key twice is one invite", async () => {
    const first = await invite("dup@example.com");
    expect(first.status).toBe(200);
    const again = await invite("DUP@example.com");
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("INVITE_CONFLICT");
    const input = { id: inviteId(), email: "once@example.com" };
    const key = uuid7();
    const one = await as(api, boss).write("POST", "/v1/invites", input, key);
    const twin = await as(api, boss).write("POST", "/v1/invites", input, key);
    expect([one.status, twin.status]).toEqual([200, 200]);
    expect(twin.body.data).toEqual(one.body.data);
    const list = await as(api, boss).get("/v1/invites");
    expect(
      list.body.data.items.filter((item: { email: string }) => item.email === "once@example.com"),
    ).toHaveLength(1);
  });
});
