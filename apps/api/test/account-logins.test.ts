import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import {
  FIXED_NOW,
  fixedClock,
  signInAs,
  startApi,
  type StartedApi,
  testBindings,
  testNow,
} from "../../../tools/test-support/api.ts";
import { makeDevice, makeVapidKeys } from "../../../packages/adapters/test/push-webpush/support.ts";
import { webHandler } from "../src/app-layer.ts";
import { DAY_MS } from "./data-support.ts";
import { as, itemId, person, TODAY, uuid7 } from "./support.ts";
import { atKst, countOf, daysFrom, fakeKma, type FakeKma, KMA_KEY } from "./weather-support.ts";

const ZONES = readFileSync(
  join(import.meta.dirname, "../../../packages/domain/test/fixtures/kma-zones.json"),
  "utf8",
);
const day = daysFrom(TODAY);

let api: StartedApi;
let boss: string;
let kma: FakeKma;
/** The addresses a notification was sent to. */
const pushed: Array<string> = [];
/** The public key and secret a browser gives with its address. */
let keys: { readonly publicKey: string; readonly auth: string };

beforeAll(async () => {
  api = await startApi({
    weatherFetch: (url) => kma.fetch(url),
    kmaKey: KMA_KEY,
    vapid: { ...(await makeVapidKeys()), subject: "mailto:ops@example.com" },
    pushFetch: async (endpoint) => {
      pushed.push(endpoint);
      return new Response(null, { status: 201 });
    },
  });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
  keys = await makeDevice();
});
afterAll(async () => {
  await api.close();
});
// notifications are sent to everyone who has a device: a test reads only its own
beforeEach(async () => {
  kma = fakeKma(ZONES, testNow);
  pushed.length = 0;
  await api.db.batch(
    ["push_subscriptions", "rain_notices", "plan_items"].map((table) =>
      api.db.prepare(`DELETE FROM ${table}`),
    ),
  );
});

const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";

/** The session a cookie names: its token is what the cookie signs. */
const loginOf = async (cookie: string): Promise<string> => {
  const token = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)).split(".")[0];
  const row = await api.db
    .prepare("SELECT id FROM auth_session WHERE token = ?")
    .bind(token)
    .first<{ id: string }>();
  if (row === null) throw new Error("the cookie names no session");
  return row.id;
};

const setLogin = async (
  cookie: string,
  columns: Readonly<Record<string, string | number>>,
): Promise<void> => {
  const names = Object.keys(columns);
  await api.db
    .prepare(
      `UPDATE auth_session SET ${names.map((name) => `${name} = ?`).join(", ")} WHERE id = ?`,
    )
    .bind(...names.map((name) => columns[name]), await loginOf(cookie))
    .run();
};

/** Ends a login the way thirty days without use do: its row stays until the login is next presented. */
const lapse = (cookie: string) => setLogin(cookie, { expires_at: FIXED_NOW - DAY_MS });

/** A person of their own with one login, and a second login of theirs. */
const twice = async (name: string) => {
  const first = await person(api, boss, name);
  const second = await signInAs(api.db, { id: first.id, email: `${name}@example.com` });
  return { id: first.id, first: first.cookie, second };
};

const logins = async (cookie: string) => {
  const got = await as(api, cookie).get("/v1/logins");
  expect(got.status).toBe(200);
  return got.body.data.items;
};
const logOut = async (cookie: string, login: string) =>
  as(api, cookie).write("DELETE", `/v1/logins/${login}`);

const address = (name: string): string => `https://push.example.com/send/${name}`;
const deviceInput = (name: string) => ({
  id: `psb_${uuid7()}`,
  endpoint: address(name),
  p256dh: keys.publicKey,
  auth: keys.auth,
});
const subscribe = async (cookie: string, name: string) => {
  const made = await as(api, cookie).write("POST", "/v1/push-subscriptions", deviceInput(name));
  expect(made.status).toBe(200);
  return made.body.data;
};
/** A device kept before logins were written: what the version before this one leaves. */
const forgetLogin = (name: string) =>
  api.db
    .prepare("UPDATE push_subscriptions SET login = NULL WHERE endpoint = ?")
    .bind(address(name))
    .run();

/** The devices as the server keeps them, by address. */
const kept = async () =>
  (
    await api.db
      .prepare("SELECT id, owner, endpoint, login FROM push_subscriptions ORDER BY endpoint")
      .all<{ id: string; owner: string; endpoint: string; login: string | null }>()
  ).results;
const keptAddresses = async () => (await kept()).map((row) => row.endpoint);

const tokenOf = async (cookie: string): Promise<string> => {
  const made = await as(api, cookie).write("POST", "/v1/tokens", {
    id: `tok_${uuid7()}`,
    name: "노트북",
    mode: "write",
  });
  expect(made.status).toBe(200);
  return made.body.data.secret;
};
const withToken = (secret: string) => as(api, undefined, { authorization: `Bearer ${secret}` });

/** An outdoor plan on a rainy afternoon, and the notifications of the morning sent: the addresses they went to. */
const rainTold = async (cookie: string): Promise<ReadonlyArray<string>> => {
  kma.weather.rain.set(day(2), { from: 12, until: 18, pop: 70 });
  await atKst(TODAY, "09:15", async () => {
    await as(api, cookie).write("PATCH", "/v1/profiles/me", { homeRegion: "11440" });
    const added = await as(api, cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "한강 산책",
      category: "appointment",
      placement: { kind: "date", on: day(2) },
      outdoor: true,
      when: { kind: "timed", start: "14:00", end: "16:00" },
    });
    expect(added.status).toBe(200);
    await api.sendRainNotices();
  });
  return pushed.toSorted();
};

/**
 * Registers a device with `between` run after the request was let in and before its row is written: the app over the same
 * D1, which waits for `between` when it comes to run that one statement.
 */
const subscribeAround = async (cookie: string, name: string, between: () => Promise<unknown>) => {
  let ran = 0;
  const wait = async () => {
    ran += 1;
    await between();
  };
  const db = new Proxy(api.db, {
    get: (target, key) => {
      if (key !== "prepare") {
        const value: unknown = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      }
      return (query: string) => {
        const statement = target.prepare(query);
        if (!/insert into "push_subscriptions"/i.test(query)) return statement;
        return {
          bind: (...values: Array<unknown>) => {
            const bound = statement.bind(...values);
            return {
              all: async () => (await wait(), bound.all()),
              run: async () => (await wait(), bound.run()),
              raw: async () => (await wait(), bound.raw()),
            };
          },
        };
      };
    },
  });
  const web = webHandler(testBindings(db, api.media), { clock: fixedClock });
  const response = await web.handler(
    new Request("http://localhost/v1/push-subscriptions", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(deviceInput(name)),
    }),
  );
  const answer = {
    status: response.status,
    clearSiteData: response.headers.get("clear-site-data"),
    body: await response.json<{ error?: { code: string } }>(),
  };
  await web.dispose();
  expect(ran).toBe(1);
  return answer;
};

describe("the list of logins", () => {
  test("account.logins.01: a person with several logins sees them all, the one asking first and marked, then the ones used last", async () => {
    const me = await twice("lg1");
    const third = await signInAs(api.db, { id: me.id, email: "lg1@example.com" });
    // the one asking was used longest ago: it is first because it asks (a login this fresh is not renewed by the read)
    await setLogin(me.first, {
      updated_at: FIXED_NOW - 3 * DAY_MS,
      expires_at: Date.now() + 30 * DAY_MS,
    });
    await setLogin(me.second, { updated_at: FIXED_NOW - 2 * DAY_MS });
    await setLogin(third, { updated_at: FIXED_NOW - DAY_MS });
    const items = await logins(me.first);
    expect(items.map((each) => each.id)).toEqual([
      await loginOf(me.first),
      await loginOf(third),
      await loginOf(me.second),
    ]);
    expect(items.map((each) => each.current)).toEqual([true, false, false]);
  });

  test("account.logins.02: a login is answered by its device, browser and days; neither the user agent, the address nor the token is", async () => {
    const me = await person(api, boss, "lg2");
    const agents: ReadonlyArray<readonly [string, { device: string; browser?: string }]> = [
      [ANDROID_CHROME, { device: "android-phone", browser: "chrome" }],
      [
        "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Safari/537.36",
        { device: "android-tablet", browser: "samsung" },
      ],
      [
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
        { device: "iphone", browser: "safari" },
      ],
      [
        "Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/143.0 Mobile/15E148 Safari/605.1.15",
        { device: "ipad", browser: "firefox" },
      ],
      [
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
        { device: "mac", browser: "chrome" },
      ],
      [
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
        { device: "windows", browser: "edge" },
      ],
      // an app added to the home screen of an iPhone names no browser
      [
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
        { device: "iphone" },
      ],
      ["curl/8.7.1", { device: "other" }],
    ];
    const written: Array<{ id: string; createdAt: number; lastUsedAt: number }> = [];
    for (const [at, [agent]] of agents.entries()) {
      const cookie = await signInAs(api.db, { id: me.id, email: "lg2@example.com" });
      // a day of its own for each login and each of the two, so that neither can stand for the other
      const createdAt = FIXED_NOW - (30 - at) * DAY_MS;
      const lastUsedAt = FIXED_NOW - (at + 1) * DAY_MS;
      await setLogin(cookie, {
        user_agent: agent,
        ip_address: "203.0.113.9",
        created_at: createdAt,
        updated_at: lastUsedAt,
      });
      written.push({ id: await loginOf(cookie), createdAt, lastUsedAt });
    }
    const got = await as(api, me.cookie).get("/v1/logins");
    const byId = new Map(got.body.data.items.map((each) => [each.id, each]));
    for (const [at, [, named]] of agents.entries()) {
      const answered = byId.get(written[at]?.id ?? "");
      expect(answered).toEqual({ ...written[at], ...named, current: false });
    }
    const text = JSON.stringify(got.body);
    expect(text).not.toContain("Mozilla");
    expect(text).not.toContain("203.0.113.9");
    expect(text).not.toContain(`tok_${me.id}`);
  });

  test("account.logins.03: another person's logins and a login that lapsed are not in the list", async () => {
    const me = await twice("lg3");
    await person(api, boss, "lg3b");
    await lapse(me.second);
    expect((await logins(me.first)).map((each) => each.id)).toEqual([await loginOf(me.first)]);
  });

  test("account.logins.04: an access token reads no logins, and neither does a request with no login", async () => {
    const me = await person(api, boss, "lg4");
    const byToken = await withToken(await tokenOf(me.cookie)).get("/v1/logins");
    expect(byToken.status).toBe(403);
    expect(byToken.body.error.code).toBe("ACCESS_DENIED");
    const nobody = await as(api).get("/v1/logins");
    expect(nobody.status).toBe(401);
    expect(nobody.body.error.code).toBe("AUTH_REQUIRED");
  });
});

describe("logging another login out", () => {
  test("account.logins.05: the login that is ended is refused from its next request on and the one that ended it goes on", async () => {
    const me = await twice("lg5");
    const other = await loginOf(me.second);
    const ended = await logOut(me.first, other);
    expect(ended.status).toBe(200);
    expect(ended.body.data).toEqual({ id: other, unboundDropped: false });
    const next = await as(api, me.second).get("/v1/whoami");
    expect(next.status).toBe(401);
    expect(next.body.error.code).toBe("AUTH_EXPIRED");
    expect((await as(api, me.first).get("/v1/whoami")).status).toBe(200);
    expect((await logins(me.first)).map((each) => each.current)).toEqual([true]);
    // ending it again: it is already gone
    expect((await logOut(me.first, other)).body.error.code).toBe("LOGIN_NOT_FOUND");
  });

  test("account.logins.06: another person's login is the same 404 as no login, and nothing of anyone goes", async () => {
    const me = await twice("lg6");
    const them = await twice("lg6b");
    await subscribe(me.first, "mine");
    await forgetLogin("mine");
    await subscribe(them.second, "theirs");
    for (const login of [await loginOf(them.second), "nologinhasthisid"]) {
      const refused = await logOut(me.first, login);
      expect(refused.status).toBe(404);
      expect(refused.body.error.code).toBe("LOGIN_NOT_FOUND");
    }
    expect((await as(api, them.second).get("/v1/whoami")).status).toBe(200);
    expect((await as(api, me.second).get("/v1/whoami")).status).toBe(200);
    expect(await keptAddresses()).toEqual([address("mine"), address("theirs")]);
  });

  test("account.logins.07: an access token ends no login, and the login that asks does not end itself", async () => {
    const me = await twice("lg7");
    await subscribe(me.first, "mine");
    await subscribe(me.second, "other");
    const secret = await tokenOf(me.first);
    const byToken = await withToken(secret).write(
      "DELETE",
      `/v1/logins/${await loginOf(me.second)}`,
    );
    expect(byToken.status).toBe(403);
    expect(byToken.body.error.code).toBe("ACCESS_DENIED");
    const itself = await logOut(me.first, await loginOf(me.first));
    expect(itself.status).toBe(409);
    expect(itself.body.error.code).toBe("LOGIN_CONFLICT");
    expect(await logins(me.first)).toHaveLength(2);
    expect(await keptAddresses()).toEqual([address("mine"), address("other")]);
  });

  test("account.logins.08: a device that says no login goes with the login, and the answer says so", async () => {
    const me = await twice("lg8");
    await subscribe(me.first, "old");
    await forgetLogin("old");
    const ended = await logOut(me.first, await loginOf(me.second));
    expect(ended.body.data.unboundDropped).toBe(true);
    expect(await keptAddresses()).toEqual([]);
  });

  test("account.logins.09: with no device that says no login, the answer says none was taken", async () => {
    const me = await twice("lg9");
    await subscribe(me.first, "mine");
    await subscribe(me.second, "other");
    const ended = await logOut(me.first, await loginOf(me.second));
    expect(ended.body.data.unboundDropped).toBe(false);
    expect(await keptAddresses()).toEqual([address("mine")]);
  });

  test("account.logins.10: only the ended login's devices and the ones with no login go, and rain is told to the ones left", async () => {
    const me = await twice("lg10");
    const third = await signInAs(api.db, { id: me.id, email: "lg10@example.com" });
    const them = await person(api, boss, "lg10b");
    await subscribe(me.first, "mine");
    await subscribe(me.second, "lost");
    await subscribe(third, "third");
    await subscribe(me.first, "old");
    await forgetLogin("old");
    await subscribe(them.cookie, "theirs");
    await forgetLogin("theirs");
    expect((await logOut(me.first, await loginOf(me.second))).status).toBe(200);
    expect(await keptAddresses()).toEqual([address("mine"), address("theirs"), address("third")]);
    expect(await rainTold(me.first)).toEqual([address("mine"), address("third")]);
  });
});

describe("a device registered while its login ends", () => {
  test("account.logins.11: a registration let in before the logout writes nothing after it, for a new address or a known one", async () => {
    const me = await twice("lg11");
    await subscribe(me.first, "mine");
    const lost = await loginOf(me.second);
    const fresh = await subscribeAround(me.second, "lost", () => logOut(me.first, lost));
    // a browser that gave its address before, to the login that stays: the late write must not take it over
    const again = await signInAs(api.db, { id: me.id, email: "lg11@example.com" });
    const before = await kept();
    const known = await subscribeAround(again, "mine", async () =>
      logOut(me.first, await loginOf(again)),
    );
    for (const refused of [fresh, known]) {
      expect(refused.status).toBe(401);
      expect(refused.body.error?.code).toBe("AUTH_EXPIRED");
      expect(refused.clearSiteData).toBe('"cache"');
    }
    expect(before).toMatchObject([{ endpoint: address("mine"), login: await loginOf(me.first) }]);
    expect(await kept()).toEqual(before);
    // a login that only ran out of days still has its row: the write goes in, as its notifications are not stopped
    const lapsing = await signInAs(api.db, { id: me.id, email: "lg11@example.com" });
    const written = await subscribeAround(lapsing, "lapsing", () => lapse(lapsing));
    expect(written.status).toBe(200);
    expect(await rainTold(me.first)).toEqual([address("lapsing"), address("mine")]);
  });

  test("account.logins.12: when ending a login fails part way, the login and its devices both stay and can be ended again", async () => {
    const me = await twice("lg12");
    await subscribe(me.second, "lost");
    const lost = await loginOf(me.second);
    // either of the two writes failing must leave the other undone, whichever runs first
    for (const table of ["auth_session", "push_subscriptions"]) {
      await api.db
        .prepare(
          `CREATE TRIGGER logout_fails BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, 'no'); END`,
        )
        .run();
      try {
        const failed = await logOut(me.first, lost);
        expect(failed.status).toBe(500);
        expect(failed.body.error.code).toBe("STORE_FAILED");
        expect(await keptAddresses()).toEqual([address("lost")]);
        expect((await as(api, me.second).get("/v1/whoami")).status).toBe(200);
      } finally {
        await api.db.prepare("DROP TRIGGER logout_fails").run();
      }
    }
    expect((await logOut(me.first, lost)).status).toBe(200);
    expect(await keptAddresses()).toEqual([]);
    expect((await as(api, me.second).get("/v1/whoami")).status).toBe(401);
  });

  test("account.logins.13: an access token registers no device", async () => {
    const me = await person(api, boss, "lg13");
    const refused = await withToken(await tokenOf(me.cookie)).write(
      "POST",
      "/v1/push-subscriptions",
      deviceInput("token"),
    );
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("ACCESS_DENIED");
    expect(await countOf(api, "push_subscriptions")).toBe(0);
  });

  test("account.logins.14: a device is kept for the login that gives it; given again by another it keeps its id and moves", async () => {
    const me = await twice("lg14");
    const first = await subscribe(me.first, "phone");
    expect(first.current).toBe(true);
    const moved = await subscribe(me.second, "phone");
    expect(moved).toEqual({ id: first.id, endpoint: address("phone"), current: true });
    expect(await kept()).toMatchObject([{ id: first.id, login: await loginOf(me.second) }]);
    const listedBy = async (cookie: string) =>
      (await as(api, cookie).get("/v1/push-subscriptions")).body.data.items;
    expect(await listedBy(me.second)).toEqual([moved]);
    expect(await listedBy(me.first)).toEqual([{ ...moved, current: false }]);
    await forgetLogin("phone");
    expect(await listedBy(me.second)).toEqual([{ ...moved, current: false }]);
  });

  test("account.logins.14: the same address given by another person, or a new address under the same id, is kept for the login that gave it", async () => {
    const me = await twice("lg14b");
    const them = await person(api, boss, "lg14c");
    const shared = await subscribe(me.first, "shared");
    // one browser, signed in as someone else: what it is told is theirs from now on, not the person's before
    expect((await subscribe(them.cookie, "shared")).id).toBe(shared.id);
    expect(await kept()).toMatchObject([{ owner: them.id, login: await loginOf(them.cookie) }]);
    expect((await as(api, me.first).get("/v1/push-subscriptions")).body.data.items).toEqual([]);

    await api.db.prepare("DELETE FROM push_subscriptions").run();
    const input = deviceInput("before");
    await as(api, me.first).write("POST", "/v1/push-subscriptions", input);
    const moved = await as(api, me.second).write("POST", "/v1/push-subscriptions", {
      ...input,
      endpoint: address("after"),
    });
    expect(moved.status).toBe(200);
    expect(await kept()).toMatchObject([
      { id: input.id, endpoint: address("after"), login: await loginOf(me.second) },
    ]);
  });

  test("account.logins.15: a login that lapsed keeps its device and is still told of rain, through another logout too", async () => {
    const me = await twice("lg15");
    const third = await signInAs(api.db, { id: me.id, email: "lg15@example.com" });
    await subscribe(me.second, "drawer");
    await lapse(me.second);
    // presented once more, the sign-in library takes the lapsed row away: the device stays all the same
    expect((await as(api, me.second).get("/v1/whoami")).status).toBe(401);
    expect((await logOut(me.first, await loginOf(third))).status).toBe(200);
    expect(await keptAddresses()).toEqual([address("drawer")]);
    expect(await rainTold(me.first)).toEqual([address("drawer")]);
  });
});

describe("a browser whose login ended", () => {
  test("account.logins.16: its 401 clears the browser's cache and nothing else; a request with no login or a token clears nothing", async () => {
    const me = await person(api, boss, "lg16");
    const secret = await tokenOf(me.cookie);
    await lapse(me.cookie);
    const ask = async (path: string, headers: Record<string, string>) => {
      const response = await fetch(`${api.url}${path}`, { headers });
      const body = await response.json<{ error: { code: string } }>();
      return {
        status: response.status,
        code: body.error.code,
        cleared: response.headers.get("clear-site-data"),
      };
    };
    const ended = { status: 401, code: "AUTH_EXPIRED", cleared: '"cache"' };
    expect(await ask("/v1/whoami", { cookie: me.cookie })).toEqual(ended);
    // the cookie stays in the browser: its next 401 says the same, on the routes that carry files too
    expect(await ask(`/v1/photos/pho_${uuid7()}/image`, { cookie: me.cookie })).toEqual(ended);
    expect(await ask("/v1/whoami", {})).toEqual({
      status: 401,
      code: "AUTH_REQUIRED",
      cleared: null,
    });
    await api.db
      .prepare("UPDATE access_tokens SET expires_at = ? WHERE owner = ?")
      .bind(FIXED_NOW - DAY_MS, me.id)
      .run();
    expect(await ask("/v1/whoami", { authorization: `Bearer ${secret}` })).toEqual({
      status: 401,
      code: "AUTH_EXPIRED",
      cleared: null,
    });
  });
});
