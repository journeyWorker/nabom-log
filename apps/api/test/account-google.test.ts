import { Effect } from "effect";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import {
  fixedClock,
  signInAs,
  startApi,
  type StartedApi,
  testBindings,
} from "../../../tools/test-support/api.ts";
import { webHandler } from "../src/app-layer.ts";
import { logged } from "../src/request-log.ts";
import { exported } from "./data-support.ts";
import { cleanJpeg, photoId, upload } from "./record-support.ts";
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
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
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

const HOUR = 60 * 60 * 1000;

/** The session cookie a real Google sign-in gives a new person, and the line of the answer that set it. */
const signedIn = async (name: string) => {
  const email = `${name}@example.com`;
  const invited = await invite(email);
  expect(invited.status).toBe(200);
  google.current?.as({ sub: `g-${name}`, email, verified: true });
  const { back } = await signInWithGoogle();
  const line =
    back.headers.getSetCookie().find((each) => each.startsWith("better-auth.session_token=")) ?? "";
  expect(line).toMatch(/; Max-Age=2592000;/);
  return { invite: String(invited.body.data.id), line, cookie: line.split(";")[0] ?? "" };
};

/** The time the sign-in library reads (`Date`) moves on; a session is renewed by the first request an hour after the last renewal. */
const later = (ms: number): void => {
  vi.setSystemTime(Date.now() + ms);
};

/** A request of the browser holding this cookie: the status, and every `Set-Cookie` of the answer. */
const ask = async (cookie: string | undefined, path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (cookie !== undefined) headers.set("cookie", cookie);
  const response = await realFetch(`${api.url}${path}`, { ...init, headers });
  await response.arrayBuffer();
  return { status: response.status, cookies: response.headers.getSetCookie() };
};

describe("a login that goes on being used", () => {
  test("account.login.15: a request more than an hour after sign-in answers with the session cookie for another thirty days", async () => {
    const { line, cookie } = await signedIn("renewed");
    later(HOUR / 2);
    expect(await ask(cookie, "/v1/whoami")).toEqual({ status: 200, cookies: [] });
    later(HOUR);
    // the same value, path and flags as at sign-in, for thirty days from now
    expect(await ask(cookie, "/v1/whoami")).toEqual({ status: 200, cookies: [line] });
    expect(await ask(cookie, "/v1/whoami")).toEqual({ status: 200, cookies: [] });
    later(2 * HOUR);
    const together = await Promise.all([1, 2, 3, 4].map(() => ask(cookie, "/v1/whoami")));
    expect(together.map((each) => each.status)).toEqual([200, 200, 200, 200]);
    expect(new Set(together.flatMap((each) => each.cookies))).toEqual(new Set([line]));
  });

  test("account.login.16: a photo file, a bundle file and a failure carry the renewed cookie too", async () => {
    const { invite: id, line, cookie } = await signedIn("files");
    const who = await as(api, cookie).get("/v1/whoami");
    const photo = photoId();
    expect((await upload(api, cookie, photo, { image: cleanJpeg(10) })).status).toBe(200);
    const bundle = await exported(api, { id: who.body.data.id, cookie });
    const renewing = async (path: string, init?: RequestInit) => {
      later(2 * HOUR);
      return ask(cookie, path, init);
    };
    const answered = (status: number) => ({ status, cookies: [line] });
    expect(await renewing(`/v1/photos/${photo}/thumbnail`)).toEqual(answered(200));
    expect(await renewing(`/v1/exports/${bundle.id}/bundle`)).toEqual(answered(200));
    expect(await renewing(`/v1/photos/${photoId()}/image`)).toEqual(answered(404));
    expect(await renewing("/v1/days/not-a-day")).toEqual(answered(400));
    expect(
      await renewing("/v1/imports?id=x", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "x",
      }),
    ).toEqual(answered(415));
    // a person whose invite was cancelled is refused after the session was read, and renewed
    expect((await as(api, boss).write("DELETE", `/v1/invites/${id}`)).status).toBe(200);
    expect(await renewing("/v1/whoami")).toEqual(answered(403));
  });

  test("account.login.17: a device whose session the server alone had renewed gets the thirty-day cookie at the next renewal", async () => {
    const { line, cookie } = await signedIn("kept");
    later(29 * 24 * HOUR);
    // what a request did before the cookie was passed on: the row lives longer, the device hears nothing
    await api.auth.api.getSession({ headers: new Headers({ cookie }) });
    later(HOUR / 2);
    expect(await ask(cookie, "/v1/whoami")).toEqual({ status: 200, cookies: [] });
    later(HOUR);
    expect(await ask(cookie, "/v1/whoami")).toEqual({ status: 200, cookies: [line] });
  });

  test("account.login.18: a request whose login ended, or that has none, is given no cookie and has none cleared", async () => {
    const { cookie } = await signedIn("ended");
    later(2 * HOUR);
    const out = await realFetch(`${api.url}/api/auth/sign-out`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json", cookie },
      body: "{}",
    });
    expect(out.status).toBe(200);
    expect(await ask(cookie, "/v1/whoami")).toEqual({ status: 401, cookies: [] });
    expect(await ask(undefined, "/v1/whoami")).toEqual({ status: 401, cookies: [] });
  });

  test("POST /api/auth/revoke-other-sessions ends the person's other logins: the next request with one is 401, the one that asked stays", async () => {
    const here = await signedIn("two-devices");
    // the same Google account again: a second device of the same person
    const there = (await signInWithGoogle()).cookie;
    expect((await ask(there, "/v1/whoami")).status).toBe(200);
    const revoked = await ask(here.cookie, "/api/auth/revoke-other-sessions", {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: "{}",
    });
    expect(revoked.status).toBe(200);
    expect((await ask(there, "/v1/whoami")).status).toBe(401);
    expect((await ask(here.cookie, "/v1/whoami")).status).toBe(200);
  });

  test("account.login.19: the log line of a 401 says its code and whether a session cookie came, never its value", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const gone = "better-auth.session_token=gone.signature";
    for (const headers of [{ cookie: gone }, {}])
      await Effect.runPromise(
        logged(
          new Request(`${api.url}/v1/whoami`, { headers }),
          (request) => realFetch(request),
          () => 0,
        ),
      );
    const lines = log.mock.calls
      .map(([line]) => line as Record<string, unknown>)
      .filter((line) => line["message"] === "request");
    expect(lines).toMatchObject([
      { status: 401, failure_code: "AUTH_EXPIRED", session_cookie: true },
      { status: 401, failure_code: "AUTH_REQUIRED", session_cookie: false },
    ]);
    expect(JSON.stringify(lines)).not.toContain("gone.signature");
  });

  test("account.login.20: requests of two people in flight together are each answered with their own cookie and no other", async () => {
    const first = await signedIn("first");
    const second = await signedIn("second");
    const photo = photoId();
    expect((await upload(api, first.cookie, photo, { image: cleanJpeg(10) })).status).toBe(200);
    // an app over the same store whose photo files wait: the first person's requests stay in flight, renewed already
    let waiting = 0;
    const allWaiting = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const media = {
      get: async (key: string) => {
        waiting += 1;
        if (waiting === 3) allWaiting.resolve();
        await release.promise;
        return api.media.get(key);
      },
    } as unknown as R2Bucket;
    const web = webHandler(testBindings(api.db, media), { clock: fixedClock });
    const send = async (cookie: string, path: string) => {
      const response = await web.handler(
        new Request(`http://localhost:5173${path}`, { headers: { cookie } }),
      );
      await response.arrayBuffer();
      return { status: response.status, cookies: response.headers.getSetCookie() };
    };
    later(2 * HOUR);
    const held = [1, 2, 3].map(() => send(first.cookie, `/v1/photos/${photo}/thumbnail`));
    await allWaiting.promise;
    const between = await Promise.all([1, 2, 3].map(() => send(second.cookie, "/v1/whoami")));
    release.resolve();
    for (const [person, answers] of [
      [first, await Promise.all(held)],
      [second, between],
    ] as const) {
      expect(answers.map((each) => each.status)).toEqual([200, 200, 200]);
      expect(answers.filter((each) => each.cookies.length > 1)).toEqual([]);
      expect(new Set(answers.flatMap((each) => each.cookies))).toEqual(new Set([person.line]));
    }
    await web.dispose();
  });
});
