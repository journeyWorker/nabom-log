import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { FIXED_NOW, signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { clockAt, DAY_MS } from "./data-support.ts";
import { as, inviteId, itemId, actorsOf, MONTH, person, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const tokenId = (): string => `tok_${uuid7()}`;

const make = (cookie: string, mode: "read" | "write" = "write", name = "노트북", id = tokenId()) =>
  as(api, cookie).write("POST", "/v1/tokens", { id, name, mode });

/** Calls the API as the token, with no browser login. */
const withToken = (secret: string) => as(api, undefined, { authorization: `Bearer ${secret}` });

const issued = async (cookie: string, mode: "read" | "write" = "write", name = "노트북") => {
  const made = await make(cookie, mode, name);
  if (made.status !== 200) throw new Error(`no token: ${JSON.stringify(made.body)}`);
  return made.body.data as { id: string; secret: string; prefix: string; expiresOn: string };
};

const stateOf = async (cookie: string): Promise<string> =>
  (await as(api, cookie).get("/v1/tokens")).body.data.items[0].state;

const addItem = (call: ReturnType<typeof withToken>, on = "2026-11-12", title = "토큰으로 적음") =>
  call.write("POST", "/v1/plan-items", { id: itemId(), title, placement: { kind: "date", on } });

describe("making a token", () => {
  test("account.token.01: the value is shown once, the list never has it, and an empty name makes nothing", async () => {
    const p = await person(api, boss, "tk1");
    const made = await make(p.cookie, "read", "에이전트");
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({
      name: "에이전트",
      mode: "read",
      state: "active",
      createdOn: "2026-11-25",
      expiresOn: "2027-02-23",
    });
    const { secret, prefix } = made.body.data;
    expect(secret).toMatch(/^nbm_[A-Za-z0-9_-]{43}$/);
    expect(prefix).toBe(secret.slice(0, 12));
    const listed = await as(api, p.cookie).get("/v1/tokens");
    expect(listed.body.data.items).toHaveLength(1);
    expect(JSON.stringify(listed.body)).not.toContain(secret);
    expect(listed.body.data.items[0]).not.toHaveProperty("secret");
    // nothing readable of the value is kept
    const kept = await api.db
      .prepare("SELECT * FROM access_tokens WHERE owner = ?")
      .bind(p.id)
      .all();
    expect(JSON.stringify(kept.results)).not.toContain(secret);
    for (const name of ["", "   ", "가".repeat(21)]) {
      const refused = await make(p.cookie, "read", name);
      expect(refused.status).toBe(400);
    }
    expect((await as(api, p.cookie).get("/v1/tokens")).body.data.items).toHaveLength(1);
    expect((await make(p.cookie, "read", "같은 이름", made.body.data.id)).status).toBe(409);
  });

  test("account.token.02: a sixth token is refused with its reason until one is revoked", async () => {
    const p = await person(api, boss, "tk2");
    const first = await issued(p.cookie);
    for (let n = 1; n < 5; n += 1) await issued(p.cookie, "read", `토큰 ${n}`);
    const sixth = await make(p.cookie);
    expect(sixth.status).toBe(409);
    expect(sixth.body.error.code).toBe("TOKEN_CONFLICT");
    expect(sixth.body.error.message).toContain("revoke");
    expect((await as(api, p.cookie).get("/v1/tokens")).body.data.items).toHaveLength(5);
    expect((await as(api, p.cookie).write("DELETE", `/v1/tokens/${first.id}`)).status).toBe(200);
    expect((await make(p.cookie)).status).toBe(200);
  });
});

describe("the list", () => {
  test("account.token.03: it shows name, mode and days of one's own tokens, and never another person's", async () => {
    const p = await person(api, boss, "tk3");
    const other = await person(api, boss, "tk3b");
    const mine = await issued(p.cookie, "write", "집 컴퓨터");
    await issued(other.cookie, "read", "남의 것");
    expect((await as(api, p.cookie).get("/v1/tokens")).body.data.items).toEqual([
      expect.objectContaining({
        id: mine.id,
        name: "집 컴퓨터",
        mode: "write",
        createdOn: "2026-11-25",
      }),
    ]);
    const first = (await as(api, p.cookie).get("/v1/tokens")).body.data.items[0];
    expect(first).not.toHaveProperty("lastUsedOn");
    await withToken(mine.secret).get("/v1/whoami");
    await clockAt(FIXED_NOW + DAY_MS, async () => {
      await withToken(mine.secret).get("/v1/whoami");
    });
    expect((await as(api, p.cookie).get("/v1/tokens")).body.data.items[0]).toMatchObject({
      lastUsedOn: "2026-11-26",
    });
  });

  test("account.token.04: another person's tokens are not in the list, an operator's own list is his only, and no login sees none", async () => {
    const p = await person(api, boss, "tk4x");
    const other = await person(api, boss, "tk4y");
    const mine = await issued(p.cookie, "write", "내 것");
    await issued(other.cookie, "read", "남의 것");
    expect(
      (await as(api, p.cookie).get("/v1/tokens")).body.data.items.map(
        (token: { id: string }) => token.id,
      ),
    ).toEqual([mine.id]);
    expect((await as(api, boss).get("/v1/tokens")).body.data.items).toEqual([]);
    expect((await as(api, undefined).get("/v1/tokens")).status).toBe(401);
  });
});

describe("revoking", () => {
  test("account.token.05: the next request with a revoked token is 401", async () => {
    const p = await person(api, boss, "tk5r");
    const token = await issued(p.cookie);
    expect((await withToken(token.secret).get("/v1/whoami")).status).toBe(200);
    expect((await as(api, p.cookie).write("DELETE", `/v1/tokens/${token.id}`)).status).toBe(200);
    const after = await withToken(token.secret).get("/v1/whoami");
    expect(after.status).toBe(401);
    expect(after.body.error.message).toContain("settings of the app");
  });

  test("account.token.06: a second revoke ends as gone, and another person's token is not one's to revoke", async () => {
    const p = await person(api, boss, "tk4");
    const token = await issued(p.cookie);
    expect((await as(api, p.cookie).write("DELETE", `/v1/tokens/${token.id}`)).status).toBe(200);
    const again = await as(api, p.cookie).write("DELETE", `/v1/tokens/${token.id}`);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("TOKEN_NOT_FOUND");
    // another person's token is not theirs to revoke
    const other = await person(api, boss, "tk4b");
    const mine = await issued(p.cookie);
    expect((await as(api, other.cookie).write("DELETE", `/v1/tokens/${mine.id}`)).status).toBe(404);
    expect((await withToken(mine.secret).get("/v1/whoami")).status).toBe(200);
  });
});

describe("using a token", () => {
  test("account.token.07: a token reads only its owner's plan", async () => {
    const p = await person(api, boss, "tk7");
    const other = await person(api, boss, "tk7b");
    await as(api, other.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "남의 일정",
      placement: { kind: "date", on: "2026-11-12" },
    });
    const writer = await issued(p.cookie, "write");
    expect((await addItem(withToken(writer.secret))).status).toBe(200);
    const read = await withToken(writer.secret).query("/v1/plan-items", MONTH);
    expect(read.status).toBe(200);
    expect(read.body.data.items.map((item: { title: string }) => item.title)).toEqual([
      "토큰으로 적음",
    ]);
    expect((await withToken(writer.secret).get("/v1/whoami")).body.data.id).toBe(p.id);
  });

  test("account.token.08: a read token cannot write, a token in the address or of no service is refused, and a cancelled invite ends the token", async () => {
    const p = await person(api, boss, "tk8");
    const writer = await issued(p.cookie, "write");
    const reader = await issued(p.cookie, "read");
    const denied = await addItem(withToken(reader.secret), "2026-11-13", "쓰면 안 됨");
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("ACCESS_DENIED");
    expect((await withToken(writer.secret).query("/v1/plan-items", MONTH)).body.data.items).toEqual(
      [],
    );
    // the address is not where a token goes
    const inUrl = await fetch(`${api.url}/v1/whoami?token=${writer.secret}`);
    expect(inUrl.status).toBe(400);
    const both = await fetch(`${api.url}/v1/whoami?token=${writer.secret}`, {
      headers: { authorization: `Bearer ${writer.secret}` },
    });
    expect(both.status).toBe(400);
    // a value that is no token of this service
    expect((await withToken("nbm_" + "x".repeat(43)).get("/v1/whoami")).status).toBe(401);
    expect((await withToken("something-else").get("/v1/whoami")).status).toBe(401);
    // an invite that was cancelled
    const invite = inviteId();
    await as(api, boss).write("POST", "/v1/invites", { id: invite, email: "tk8c@example.com" });
    const cookie = await signInAs(api.db, { id: "usr_tk8c", email: "tk8c@example.com" });
    const token = await issued(cookie);
    expect((await withToken(token.secret).get("/v1/whoami")).status).toBe(200);
    expect((await as(api, boss).write("DELETE", `/v1/invites/${invite}`)).status).toBe(200);
    const after = await withToken(token.secret).get("/v1/whoami");
    expect(after.status).toBe(403);
    expect(after.body.error.code).toBe("MEMBER_DENIED");
  });
});

describe("a token's days", () => {
  test("account.token.09: from its day a token is expired and refused, and the list says so; a new one can be made", async () => {
    const p = await person(api, boss, "tk9");
    const token = await issued(p.cookie);
    await clockAt(FIXED_NOW + 91 * DAY_MS, async () => {
      expect(await stateOf(p.cookie)).toBe("expired");
      const refused = await withToken(token.secret).get("/v1/whoami");
      expect(refused.status).toBe(401);
      expect(refused.body.error.code).toBe("AUTH_EXPIRED");
      // an expired token does not hold one of the five
      for (let n = 0; n < 5; n += 1)
        expect((await make(p.cookie, "read", `새 ${n}`)).status).toBe(200);
    });
  });

  test("account.token.10: before its day a token only shows as expiring in the last seven days, and requests pass and do not extend it", async () => {
    const p = await person(api, boss, "tk10");
    const token = await issued(p.cookie);
    expect(await stateOf(p.cookie)).toBe("active");
    await clockAt(FIXED_NOW + 82 * DAY_MS, async () => {
      expect(await stateOf(p.cookie)).toBe("active");
    });
    await clockAt(FIXED_NOW + 84 * DAY_MS, async () => {
      expect(await stateOf(p.cookie)).toBe("expiring");
      expect((await withToken(token.secret).get("/v1/whoami")).status).toBe(200);
    });
    await clockAt(FIXED_NOW + 89 * DAY_MS, async () => {
      expect((await withToken(token.secret).get("/v1/whoami")).status).toBe(200);
    });
    expect((await as(api, p.cookie).get("/v1/tokens")).body.data.items[0].expiresOn).toBe(
      "2027-02-23",
    );
  });
});

describe("what a token cannot do", () => {
  test("account.token.11: it cannot make or revoke tokens, and an operator's token is not an operator's", async () => {
    const p = await person(api, boss, "tk11");
    const mine = await issued(p.cookie);
    const viaToken = withToken(mine.secret);
    const made = await make("", "write");
    expect(made.status).toBe(401);
    const tryMake = await viaToken.write("POST", "/v1/tokens", {
      id: tokenId(),
      name: "더",
      mode: "read",
    });
    expect(tryMake.status).toBe(403);
    expect(tryMake.body.error.message).toContain("cannot make or revoke");
    const tryRevoke = await viaToken.write("DELETE", `/v1/tokens/${mine.id}`);
    expect(tryRevoke.status).toBe(403);
    expect((await as(api, p.cookie).get("/v1/tokens")).body.data.items).toHaveLength(1);
    const bossToken = await issued(boss, "write", "운영자 것");
    const call = withToken(bossToken.secret);
    expect((await call.get("/v1/whoami")).body.data.operator).toBe(false);
    expect((await call.get("/v1/invites")).status).toBe(403);
    expect((await as(api, boss).get("/v1/invites")).status).toBe(200);
  });

  test("account.token.12: a write by a token is in the journal with the token's number, and the screens show nothing of it", async () => {
    const p = await person(api, boss, "tk12");
    const token = await issued(p.cookie, "write");
    const id = itemId();
    const written = await withToken(token.secret).write("POST", "/v1/plan-items", {
      id,
      title: "토큰이 적음",
      placement: { kind: "date", on: "2026-11-12" },
    });
    expect(written.status).toBe(200);
    await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "내가 적음",
      placement: { kind: "date", on: "2026-11-12" },
    });
    expect(await actorsOf(api, p.id)).toEqual([token.id, p.id]);
    const screen = (await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items;
    expect(JSON.stringify(screen)).not.toContain(token.id);
    expect(screen).toHaveLength(2);
  });
});
