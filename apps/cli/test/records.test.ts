import { createServer } from "node:http";
import { contractOperations, IssuedToken, ScheduleSpec, setup, specsOf } from "@nabom/contract";
import { Schema } from "effect";
import { afterAll, assert, beforeAll, describe, expect, test } from "vite-plus/test";
import {
  FIXED_NOW,
  setNow,
  signInAs,
  startApi,
  type StartedApi,
} from "../../../tools/test-support/api.ts";
import { dataOf, envelopeOf, nabom, type Ran } from "./run.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A UUIDv7 made at `at`: what a device or the CLI makes for a command. */
const uuid7 = (at = Date.now()): string => {
  const time = at.toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  // the server's clock is the real one for this file: the keys the CLI makes are dated by the CLI's clock
  setNow(Date.now());
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});

afterAll(async () => {
  setNow(FIXED_NOW);
  await api.close();
});

/** The `data` of an HTTP answer, to be read with the Schema of its operation. A failure has none. */
const Answered = Schema.Struct({ data: Schema.optionalKey(Schema.Unknown) });

/** What the tests read of an answer a command printed. */
const Listed = Schema.Struct({ items: Schema.Array(Schema.Struct({ title: Schema.String })) });
const Named = Schema.Struct({ id: Schema.String });
const Previewed = Schema.Struct({ planDigest: Schema.String });
const Commands = Schema.Struct({
  operations: Schema.Array(Schema.Struct({ operation: Schema.String })),
});

const http = async (
  login: { readonly cookie?: string; readonly token?: string },
  method: string,
  path: string,
  body?: unknown,
) => {
  const response = await fetch(`${api.url}${path}`, {
    method,
    headers: {
      ...(login.cookie === undefined ? {} : { cookie: login.cookie }),
      ...(login.token === undefined ? {} : { authorization: `Bearer ${login.token}` }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(method === "GET" || method === "QUERY" ? {} : { "idempotency-key": uuid7() }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    body: Schema.decodeUnknownSync(Answered)(await response.json()),
  };
};

interface Invited {
  readonly id: string;
  readonly cookie: string;
  /** The environment of a `nabom` that may read and write. */
  readonly env: Readonly<Record<string, string>>;
  readonly token: string;
}

/** A person invited by the operator and signed in, with a token of the given mode: the token is `NABOM_TOKEN`. */
const person = async (name: string, mode: "read" | "write" = "write"): Promise<Invited> => {
  const email = `${name}@example.com`;
  await http({ cookie: boss }, "POST", "/v1/invites", { id: `inv_${uuid7()}`, email });
  const id = `usr_${name}`;
  const cookie = await signInAs(api.db, { id, email });
  const made = await http({ cookie }, "POST", "/v1/tokens", {
    id: `tok_${uuid7()}`,
    name: "터미널",
    mode,
  });
  const token = Schema.decodeUnknownSync(IssuedToken)(made.body.data).secret;
  return { id, cookie, token, env: { NABOM_URL: api.url, NABOM_TOKEN: token } };
};

const itemId = (): string => `itm_${uuid7()}`;

const DECEMBER = { where: { on: { $gte: "2026-12-01", $lte: "2026-12-31" } } };

const month = async (who: Invited) => {
  const listed = await http({ token: who.token }, "QUERY", "/v1/plan-items?limit=200", DECEMBER);
  const { output } = ScheduleSpec.collections["plan-items"].operations.list;
  return Schema.decodeUnknownSync(output)(listed.body.data).items;
};

const write = (who: Invited, title: string, on: string) => {
  const id = itemId();
  return http({ token: who.token }, "POST", "/v1/plan-items", {
    id,
    title,
    placement: { kind: "date", on },
  }).then((reply) => ({ id, reply }));
};

const Failed = Schema.Struct({
  error: Schema.Struct({
    code: Schema.String,
    message: Schema.String,
    hint: Schema.optionalKey(Schema.Struct({ text: Schema.optionalKey(Schema.String) })),
    field: Schema.optionalKey(Schema.String),
  }),
});

const failureOf = (ran: Ran) => Schema.decodeUnknownSync(Failed)(envelopeOf(ran)).error;

const WithMeta = Schema.Struct({
  meta: Schema.Struct({
    page: Schema.optionalKey(Schema.Struct({ nextCursor: Schema.optionalKey(Schema.String) })),
    next: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({
          operation: Schema.String,
          arguments: Schema.Record(Schema.String, Schema.Unknown),
        }),
      ),
    ),
    "x-idempotency-key": Schema.optionalKey(Schema.String),
  }),
});

const metaOf = (ran: Ran) => Schema.decodeUnknownSync(WithMeta)(envelopeOf(ran)).meta;

describe("access", () => {
  test("cli.records.01: whoami shows the account of the token, the document the API gives", async () => {
    const who = await person("cr01");
    const ran = await nabom(["whoami", "--json"], who.env);
    expect(ran.code).toBe(0);
    const http_ = dataOf(
      await (
        await fetch(`${api.url}/v1/whoami`, { headers: { authorization: `Bearer ${who.token}` } })
      ).text(),
    );
    expect(envelopeOf(ran)).toMatchObject({ ok: true, data: http_ });
    expect(JSON.stringify(http_)).toContain("usr_cr01");
  });

  test("cli.records.02: without a token nothing is sent and the settings of the app are named; a rejected token is the server's answer", async () => {
    let requests = 0;
    const server = createServer((_request, response) => {
      requests += 1;
      response.end();
    });
    const listening = Promise.withResolvers<void>();
    server.listen(0, "127.0.0.1", () => listening.resolve());
    await listening.promise;
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("no port");
    const missing = await nabom(["plan-item", "list", "--json"], {
      NABOM_URL: `http://127.0.0.1:${address.port}`,
    });
    const closed = Promise.withResolvers<void>();
    server.close(() => closed.resolve());
    await closed.promise;
    expect(missing.code).toBe(2);
    expect(requests).toBe(0);
    expect(failureOf(missing)).toMatchObject({ code: "AUTH_REQUIRED" });
    expect(failureOf(missing).hint?.text).toContain("settings of the app");
    const rejected = await nabom(["whoami", "--json"], {
      NABOM_URL: api.url,
      NABOM_TOKEN: `nbm_${"x".repeat(43)}`,
    });
    expect(rejected.code).toBe(2);
    expect(failureOf(rejected)).toMatchObject({ code: "AUTH_REQUIRED" });
    expect(failureOf(rejected).message).toContain("settings of the app");
  });
});

describe("reading", () => {
  test("cli.records.03: a month's items are listed and the cursor opens the next page", async () => {
    const who = await person("cr03");
    await write(who, "하나", "2026-12-01");
    await write(who, "둘", "2026-12-02");
    await write(who, "셋", "2026-12-03");
    await write(who, "다음 달", "2027-01-05");
    const filter = JSON.stringify(DECEMBER.where);
    const first = await nabom(
      ["plan-item", "list", "--filter", filter, "--limit", "2", "--json"],
      who.env,
    );
    expect(first.code).toBe(0);
    const page = Schema.decodeUnknownSync(Listed)(dataOf(first.stdout));
    expect(page.items).toHaveLength(2);
    const nextCursor = metaOf(first).page?.nextCursor;
    assert(typeof nextCursor === "string");
    const second = await nabom(
      ["plan-item", "list", "--filter", filter, "--limit", "2", "--cursor", nextCursor, "--json"],
      who.env,
    );
    expect(second.code).toBe(0);
    const rest = Schema.decodeUnknownSync(Listed)(dataOf(second.stdout));
    expect(rest.items).toHaveLength(1);
    const titles = [...page.items, ...rest.items].map((item) => item.title);
    expect(titles).toEqual(["하나", "둘", "셋"]);
  });

  test("cli.records.04: a field the collection does not allow is refused and named", async () => {
    const who = await person("cr04");
    const ran = await nabom(
      ["plan-item", "list", "--filter", '{"secret":{"$eq":1}}', "--json"],
      who.env,
    );
    expect(ran.code).toBe(2);
    expect(failureOf(ran)).toMatchObject({ code: "QUERY_INVALID" });
    expect(failureOf(ran).field).toContain("secret");
  });

  test("cli.records.13: event summarize --after counts the events after a position by scope", async () => {
    const who = await person("cr13");
    await write(who, "기록", "2026-12-04");
    const ran = await nabom(["event", "summarize", "--after", "0", "--json"], who.env);
    expect(ran.code).toBe(0);
    const answered = await http({ token: who.token }, "QUERY", "/v1/events/summarize", {
      where: { seq: { $gt: 0 } },
      groupBy: ["scope"],
    });
    expect(envelopeOf(ran)).toMatchObject({ ok: true, data: answered.body.data });
    expect(JSON.stringify(answered.body.data)).toContain("schedule:month");
  });
});

describe("writing", () => {
  test("cli.records.05: a plan item written by the command is in the month of the app", async () => {
    const who = await person("cr05");
    const ran = await nabom(
      ["plan-item", "create", "--title", "산책", "--on", "2026-12-05", "--json"],
      who.env,
    );
    expect(ran.code).toBe(0);
    expect(await month(who)).toMatchObject([{ title: "산책", placement: { on: "2026-12-05" } }]);
  });

  test("cli.records.06: input the server refuses exits 2 with the cause and writes nothing", async () => {
    const who = await person("cr06");
    const ran = await nabom(
      ["plan-item", "create", "--title", "없는 날", "--on", "2026-13-45", "--json"],
      who.env,
    );
    expect(ran.code).toBe(2);
    expect(failureOf(ran)).toMatchObject({ code: "INPUT_INVALID" });
    const missing = await nabom(["plan-item", "create", "--on", "2026-12-05", "--json"], who.env);
    expect(missing.code).toBe(2);
    expect(failureOf(missing)).toMatchObject({ code: "INPUT_INVALID", field: "/title" });
    expect(await month(who)).toHaveLength(0);
  });

  test("cli.records.09: the same --idempotency-key twice is one plan item, and a key nabom makes is printed", async () => {
    const who = await person("cr09");
    const key = uuid7();
    const args = [
      "plan-item",
      "create",
      "--title",
      "한 번만",
      "--on",
      "2026-12-06",
      "--idempotency-key",
      key,
    ];
    const first = await nabom([...args, "--json"], who.env);
    const second = await nabom([...args, "--json"], who.env);
    expect([first.code, second.code]).toEqual([0, 0]);
    expect(dataOf(second.stdout)).toEqual(dataOf(first.stdout));
    expect(await month(who)).toHaveLength(1);
    expect(metaOf(first)["x-idempotency-key"]).toBeUndefined();
    const made = await nabom(
      ["plan-item", "create", "--title", "키는 내가", "--on", "2026-12-07", "--json"],
      who.env,
    );
    expect(made.code).toBe(0);
    expect(metaOf(made)["x-idempotency-key"]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    const text = await nabom(
      ["plan-item", "create", "--title", "글로 봄", "--on", "2026-12-08"],
      who.env,
    );
    expect(text.stdout).toMatch(/idempotency-key: [0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
  });

  test("cli.records.10: a key older than 90 days is refused with the reason to use a new key", async () => {
    const who = await person("cr10");
    const old = uuid7(Date.now() - 100 * DAY_MS);
    const ran = await nabom(
      [
        "plan-item",
        "create",
        "--title",
        "옛 키",
        "--on",
        "2026-12-09",
        "--idempotency-key",
        old,
        "--json",
      ],
      who.env,
    );
    expect(ran.code).toBe(2);
    expect(failureOf(ran)).toMatchObject({ code: "OPERATION_EXPIRED" });
    expect(failureOf(ran).hint?.text).toContain("new key");
    expect(await month(who)).toHaveLength(0);
  });

  test("cli.records.14: a token that only reads cannot write, and the server's refusal is shown", async () => {
    const who = await person("cr14", "read");
    const ran = await nabom(
      ["plan-item", "create", "--title", "읽기 전용", "--on", "2026-12-10", "--json"],
      who.env,
    );
    expect(ran.code).toBe(2);
    expect(failureOf(ran)).toMatchObject({ code: "ACCESS_DENIED" });
    expect(failureOf(ran).message).toContain("settings of the app");
    expect(await month(who)).toHaveLength(0);
    expect((await nabom(["plan-item", "list", "--json"], who.env)).code).toBe(0);
  });
});

describe("what cannot be undone", () => {
  test("cli.records.07, cli.records.08: a delete only previews until it is committed with the preview's digest, a wrong digest or restore number is refused, and the journal has the delete", async () => {
    const who = await person("cr08");
    const { id } = await write(who, "지울 것", "2026-12-11");
    const preview = await nabom(["plan-item", "delete", id, "--json"], who.env);
    expect(preview.code).toBe(0);
    expect(envelopeOf(preview)).toMatchObject({
      ok: true,
      data: { committed: false, effects: [{ target: id }] },
    });
    expect(metaOf(preview).next?.[0]).toMatchObject({
      operation: "plan-item.delete",
      arguments: { id, commit: true },
    });
    expect(await month(who)).toHaveLength(1);
    const stale = await nabom(
      [
        "plan-item",
        "delete",
        id,
        "--commit",
        "--plan-digest",
        `sha256:${"0".repeat(64)}`,
        "--json",
      ],
      who.env,
    );
    expect(stale.code).toBe(2);
    expect(failureOf(stale)).toMatchObject({ code: "PLAN_STALE" });
    const bare = await nabom(["plan-item", "delete", id, "--commit", "--json"], who.env);
    expect(bare.code).toBe(2);
    expect(await month(who)).toHaveLength(1);
    // the server's own schema checks the answer: the test reads only the number it sends back
    const digest = Schema.decodeUnknownSync(Previewed)(dataOf(preview.stdout)).planDigest;
    const ran = await nabom(
      ["plan-item", "delete", id, "--commit", "--plan-digest", digest, "--json"],
      who.env,
    );
    expect(ran.code).toBe(0);
    expect(envelopeOf(ran)).toMatchObject({
      ok: true,
      data: { committed: true, planDigest: digest },
    });
    expect(await month(who)).toHaveLength(0);
    const journal = await api.db
      .prepare("SELECT type FROM journal WHERE owner = ? ORDER BY seq")
      .bind(who.id)
      .all<{ type: string }>();
    expect(journal.results.map((row) => row.type)).toContain("schedule/ItemDiscarded");
    // a file of this account, previewed in the app: the command only applies it with the number the preview gave
    const made = await nabom(["export", "create", "--json"], who.env);
    expect(made.code).toBe(0);
    await api.advanceAll();
    const exportId = Schema.decodeUnknownSync(Named)(dataOf(made.stdout)).id;
    const bundle = await fetch(`${api.url}/v1/exports/${exportId}/bundle`, {
      headers: { cookie: who.cookie },
    });
    const importId = `imp_${uuid7()}`;
    const file = await fetch(`${api.url}/v1/imports?id=${importId}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: who.cookie },
      body: await bundle.text(),
    });
    expect(file.status).toBe(200);
    const apply = ["import", "apply", importId, "--confirmation", "0".repeat(64)];
    const applyPreview = await nabom([...apply, "--json"], who.env);
    expect(applyPreview.code).toBe(0);
    const { planDigest } = Schema.decodeUnknownSync(Previewed)(dataOf(applyPreview.stdout));
    const wrong = await nabom(
      [...apply, "--commit", "--plan-digest", planDigest, "--json"],
      who.env,
    );
    expect(wrong.code).toBe(2);
    expect(failureOf(wrong)).toMatchObject({ code: "IMPORT_CONFLICT" });
  });
});

describe("discovery", () => {
  test("cli.records.11: nabom schema lists every command and the input of one", async () => {
    const ran = await nabom(["schema", "--json"], {});
    expect(ran.code).toBe(0);
    const listed = Schema.decodeUnknownSync(Commands)(dataOf(ran.stdout)).operations.map(
      (entry) => entry.operation,
    );
    const wanted = contractOperations(specsOf(setup))
      .filter((operation) => operation.spec.surfaces.includes("cli"))
      .map((operation) => operation.cli.join("."));
    expect(wanted).toContain("plan-series.create");
    for (const command of wanted) expect(listed).toContain(command);
    const one = await nabom(["schema", "plan-item.create", "--json"], {});
    expect(one.code).toBe(0);
    for (const argument of ["title", "on", "idempotencyKey"])
      expect(one.stdout).toContain(`"${argument}"`);
  });

  test("cli.records.12: a command that does not exist exits 2", async () => {
    const ran = await nabom(["plan-item", "frobnicate", "--json"], {});
    expect(ran.code).toBe(2);
    expect(failureOf(ran)).toMatchObject({ code: "OPERATION_NOT_FOUND" });
  });
});
