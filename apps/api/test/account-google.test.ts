import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, inviteId } from "./support.ts";

let api: StartedApi;
let boss: string;

const ORIGIN = "http://localhost:5173";
const realFetch = globalThis.fetch;

const base64url = (bytes: ArrayBuffer | string): string =>
  Buffer.from(typeof bytes === "string" ? bytes : new Uint8Array(bytes))
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** Google's side, as the sign-in library asks it: a signing key, and the token endpoint that answers with a signed ID token. */
const makeGoogle = async () => {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = Object.assign(await crypto.subtle.exportKey("jwk", pair.publicKey), {
    kid: "k1",
    alg: "RS256",
    use: "sig",
  });
  const idTokenOf = async (profile: { sub: string; email: string; verified: boolean }) => {
    const now = Math.floor(Date.now() / 1000);
    const head = base64url(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }));
    const body = base64url(
      JSON.stringify({
        iss: "https://accounts.google.com",
        aud: "test-client",
        sub: profile.sub,
        email: profile.email,
        email_verified: profile.verified,
        name: profile.email,
        iat: now,
        exp: now + 3600,
      }),
    );
    const signature = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      pair.privateKey,
      new TextEncoder().encode(`${head}.${body}`),
    );
    return `${head}.${body}.${base64url(signature)}`;
  };
  let answerWith: Promise<string> = Promise.reject(new Error("no Google answer set"));
  answerWith.catch(() => undefined);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url === "https://oauth2.googleapis.com/token")
      return answerWith.then((idToken) =>
        Response.json({
          access_token: "access",
          token_type: "Bearer",
          expires_in: 3600,
          id_token: idToken,
        }),
      );
    if (url.startsWith("https://www.googleapis.com/oauth2/v3/certs"))
      return Promise.resolve(Response.json({ keys: [jwk] }));
    return realFetch(input, init);
  }) as typeof fetch;
  return {
    as: (profile: { sub: string; email: string; verified: boolean }) => {
      answerWith = idTokenOf(profile);
    },
  };
};

const cookiesOf = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");

/** What a person does: press "sign in with Google", come back from Google with a code. The answer of the callback, not followed. */
const signInWithGoogle = async () => {
  const start = await realFetch(`${api.url}/api/auth/sign-in/social`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ provider: "google", callbackURL: "/" }),
  });
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const state = new URL(url).searchParams.get("state") ?? "";
  const back = await realFetch(
    `${api.url}/api/auth/callback/google?code=from-google&state=${state}`,
    { headers: { cookie: cookiesOf(start), origin: ORIGIN }, redirect: "manual" },
  );
  return { back, cookie: cookiesOf(back) };
};

const userCount = async (email: string): Promise<number> =>
  (
    await api.db
      .prepare("SELECT COUNT(*) AS n FROM auth_user WHERE email = ?")
      .bind(email)
      .first<{ n: number }>()
  )?.n ?? 0;

const google = { current: undefined as undefined | Awaited<ReturnType<typeof makeGoogle>> };

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
  google.current = await makeGoogle();
});
afterEach(() => undefined);
afterAll(async () => {
  globalThis.fetch = realFetch;
  await api.close();
});

const invite = (email: string) =>
  as(api, boss).write("POST", "/v1/invites", { id: inviteId(), email });

describe("coming back from Google", () => {
  test("account.login.12: a person who signed in with Google before comes back through the callback, is signed in and whoami answers with them", async () => {
    expect((await invite("again@example.com")).status).toBe(200);
    google.current?.as({ sub: "g-again", email: "again@example.com", verified: true });
    const first = await signInWithGoogle();
    expect(first.back.status).toBe(302);
    expect(first.back.headers.get("location")).not.toContain("error");
    const second = await signInWithGoogle();
    // the second time the account is found by its provider and its id, with its owner, in one read
    expect(second.back.status).toBe(302);
    expect(second.back.headers.get("location")).not.toContain("error");
    expect(second.cookie).toContain("session_token");
    const who = await as(api, second.cookie).get("/v1/whoami");
    expect(who.status).toBe(200);
    expect(who.body.data).toMatchObject({ operator: false });
    expect(await userCount("again@example.com")).toBe(1);
  });

  test("account.login.13: an invited, verified Google account signing in for the first time through the callback is made a person and signed in", async () => {
    expect((await invite("fresh@example.com")).status).toBe(200);
    google.current?.as({ sub: "g-fresh", email: "fresh@example.com", verified: true });
    const { back, cookie } = await signInWithGoogle();
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).not.toContain("error");
    expect(await userCount("fresh@example.com")).toBe(1);
    const who = await as(api, cookie).get("/v1/whoami");
    expect(who.status).toBe(200);
    const row = await api.db
      .prepare(
        "SELECT provider_id AS p, account_id AS a FROM auth_account WHERE user_id = (SELECT id FROM auth_user WHERE email = ?)",
      )
      .bind("fresh@example.com")
      .first<{ p: string; a: string }>();
    expect(row).toEqual({ p: "google", a: "g-fresh" });
  });

  test("account.login.14: a Google account that is not invited or not verified coming back through the callback is sent back with a reason, makes no person and is not a server error", async () => {
    google.current?.as({ sub: "g-stranger", email: "stranger2@example.com", verified: true });
    const stranger = await signInWithGoogle();
    expect(stranger.back.status).toBe(302);
    expect(stranger.back.headers.get("location")).toContain("error");
    expect(stranger.back.headers.get("location")).not.toContain("internal_server_error");
    expect(await userCount("stranger2@example.com")).toBe(0);
    expect((await invite("unverified2@example.com")).status).toBe(200);
    google.current?.as({ sub: "g-unv", email: "unverified2@example.com", verified: false });
    const unverified = await signInWithGoogle();
    expect(unverified.back.status).toBe(302);
    expect(unverified.back.headers.get("location")).toContain("error");
    expect(unverified.back.headers.get("location")).not.toContain("internal_server_error");
    expect(await userCount("unverified2@example.com")).toBe(0);
  });
});
