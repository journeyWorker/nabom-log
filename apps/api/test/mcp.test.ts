import { readFileSync } from "node:fs";
import { ErrorBody } from "@nabom/contract";
import { Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, actorsOf, MONTH, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const issued = async (cookie: string, mode: "read" | "write") => {
  const made = await as(api, cookie).write("POST", "/v1/tokens", {
    id: `tok_${uuid7()}`,
    name: "에이전트",
    mode,
  });
  return made.body.data;
};

/** A JSON-RPC answer, or the HTTP envelope of a request refused before the protocol. */
const Rpc = Schema.fromJsonString(
  Schema.Struct({
    result: Schema.optionalKey(Schema.Unknown),
    error: Schema.optionalKey(
      Schema.Struct({ code: Schema.Union([Schema.Int, Schema.String]), message: Schema.String }),
    ),
  }),
);

const ToolList = Schema.Struct({
  tools: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      description: Schema.String,
      inputSchema: Schema.Struct({
        properties: Schema.Struct({ op: Schema.Struct({ enum: Schema.Array(Schema.String) }) }),
      }),
    }),
  ),
});

const ToolResult = Schema.Struct({
  isError: Schema.optionalKey(Schema.Boolean),
  content: Schema.NonEmptyArray(Schema.Struct({ text: Schema.String })),
});

/** The HTTP document of an operation, which is the text of a tool's result. */
const Document = Schema.fromJsonString(
  Schema.Struct({
    ok: Schema.Boolean,
    data: Schema.optionalKey(Schema.Unknown),
    error: Schema.optionalKey(ErrorBody),
  }),
);

const Named = Schema.Struct({ id: Schema.String });
const Titled = Schema.Struct({ items: Schema.Array(Schema.Struct({ title: Schema.String })) });

/** The id of what an operation answered with. */
const idOf = (answer: { readonly document: { readonly data?: unknown } }): string =>
  Schema.decodeUnknownSync(Named)(answer.document.data).id;

let rpcId = 0;
const rpc = async (secret: string | undefined, method: string, params?: unknown) => {
  const response = await fetch(`${api.url}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(secret === undefined ? {} : { authorization: `Bearer ${secret}` }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: (rpcId += 1),
      method,
      ...(params === undefined ? {} : { params }),
    }),
  });
  const text = await response.text();
  return { status: response.status, text, body: Schema.decodeUnknownSync(Rpc)(text) };
};

/** Calls one operation of a tool; the answer of the operation is the HTTP document in the text of the result. */
const tool = async (
  secret: string,
  name: string,
  op: string,
  args: Record<string, unknown> = {},
) => {
  const reply = await rpc(secret, "tools/call", { name, arguments: { op, args } });
  const result = Schema.decodeUnknownSync(ToolResult)(reply.body.result);
  const [{ text }] = result.content;
  return {
    status: reply.status,
    isError: result.isError ?? false,
    text,
    document: Schema.decodeUnknownSync(Document)(text),
  };
};

const create = (secret: string, title: string, on = "2026-11-12", operation = uuid7()) =>
  tool(secret, "schedule", "plan-items.create", {
    id: itemId(),
    title,
    placement: { kind: "date", on },
    operation,
  });

describe("connecting", () => {
  test("mcp.records.01: a token connects and sees one tool for each plugin with its operations", async () => {
    const p = await person(api, boss, "mc1");
    const token = await issued(p.cookie, "read");
    const hello = await rpc(token.secret, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(hello.status).toBe(200);
    expect(hello.body.result).toMatchObject({
      protocolVersion: "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "nabom-log" },
    });
    const listed = await rpc(token.secret, "tools/list");
    const { tools } = Schema.decodeUnknownSync(ToolList)(listed.body.result);
    expect(tools.map((each) => each.name).toSorted()).toEqual([
      "account",
      "app",
      "data",
      "insight",
      "record",
      "routine",
      "schedule",
      "weather",
    ]);
    const schedule = tools.find((each) => each.name === "schedule");
    expect(schedule?.inputSchema.properties.op.enum).toContain("plan-items.create");
    expect(schedule?.description).toContain("plan-items.delete");
    expect(schedule?.description).toContain("confirm: true");
    // photos and the bundle are not here: only dates and counts, and the state of an export
    const record = tools.find((each) => each.name === "record");
    expect(record?.inputSchema.properties.op.enum).not.toContain("photos.attach");
    const data = tools.find((each) => each.name === "data");
    expect(data?.inputSchema.properties.op.enum).toEqual(
      expect.arrayContaining(["exports.create", "exports.get", "imports.apply"]),
    );
    const operations = tools.flatMap((each) => each.inputSchema.properties.op.enum);
    expect(
      operations.filter((name) => /bundle|token|photos\.(attach|detach)|upload/.test(name)),
    ).toEqual([]);
    const ping = await rpc(token.secret, "ping");
    expect(ping.body.result).toEqual({});
  });

  test("mcp.records.02: no token is 401 with where to make one, and a browser login or a token in the address is no way in", async () => {
    const p = await person(api, boss, "mc2x");
    const token = await issued(p.cookie, "read");
    // refused ways in
    const none = await rpc(undefined, "tools/list");
    expect(none.status).toBe(401);
    expect(none.body.error?.message).toContain("settings of the app");
    expect((await rpc("nbm_" + "y".repeat(43), "tools/list")).status).toBe(401);
    const login = await fetch(`${api.url}/mcp`, {
      method: "POST",
      headers: { cookie: p.cookie, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(login.status).toBe(401);
    const inUrl = await fetch(`${api.url}/mcp?token=${token.secret}`, {
      method: "POST",
      body: "{}",
    });
    expect(inUrl.status).toBe(400);
    expect((await fetch(`${api.url}/mcp`, { method: "GET" })).status).toBe(405);
    // the protocol is the SDK's: a GET has no stream to open here
    const get = await fetch(`${api.url}/mcp`, {
      method: "GET",
      headers: { authorization: `Bearer ${token.secret}`, accept: "text/event-stream" },
    });
    expect(get.status).toBe(405);
    const noAccept = await fetch(`${api.url}/mcp`, {
      method: "POST",
      headers: { authorization: `Bearer ${token.secret}`, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(noAccept.status).toBe(406);
  });
});

describe("reading", () => {
  test("mcp.records.03: a month of plans is the owner's, and the diary and the line are lengths until they are asked for", async () => {
    const p = await person(api, boss, "mc2");
    const other = await person(api, boss, "mc2b");
    const token = await issued(p.cookie, "read");
    await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "내 일정",
      placement: { kind: "date", on: "2026-11-12" },
    });
    await as(api, other.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "남의 일정",
      placement: { kind: "date", on: "2026-11-12" },
    });
    const month = await tool(token.secret, "schedule", "plan-items.list", MONTH);
    expect(month.isError).toBe(false);
    expect(month.document.ok).toBe(true);
    expect(
      Schema.decodeUnknownSync(Titled)(month.document.data).items.map((item) => item.title),
    ).toEqual(["내 일정"]);
    await as(api, p.cookie).write("POST", "/v1/days/2026-11-20/line", {
      text: "한 줄 글",
      today: TODAY,
    });
    await as(api, p.cookie).write("POST", "/v1/days/2026-11-20/diary", {
      text: "비밀 일기 글",
      today: TODAY,
    });
    const plain = await tool(token.secret, "record", "days.list");
    expect(plain.text).not.toContain("한 줄 글");
    expect(plain.document.data).toHaveProperty(
      "items.0",
      expect.objectContaining({ day: "2026-11-20", lineLength: 5, diaryLength: 7 }),
    );
    const getPlain = await tool(token.secret, "record", "days.get", { id: "2026-11-20" });
    expect(getPlain.text).not.toContain("비밀 일기 글");
    expect(getPlain.document.data).toMatchObject({ lineLength: 5, diaryLength: 7 });
    const withLine = await tool(token.secret, "record", "days.list", { include: ["line"] });
    expect(withLine.document.data).toHaveProperty("items.0.line", "한 줄 글");
    const withDiary = await tool(token.secret, "record", "days.get", {
      id: "2026-11-20",
      include: ["diary"],
    });
    expect(withDiary.document.data).toHaveProperty("diary", "비밀 일기 글");
    expect(withDiary.document.data).toHaveProperty("lineLength", 5);
    // a card of the month's moments is a text of the day too
    const moments = await tool(token.secret, "insight", "insights.list", {
      where: { month: { $eq: "2026-11" }, asOf: { $eq: TODAY } },
      include: ["moments"],
    });
    expect(moments.isError).toBe(false);
    expect(JSON.stringify(moments.document.data)).not.toContain("비밀 일기 글");
    expect(JSON.stringify(moments.document.data)).not.toContain("한 줄 글");
    expect(JSON.stringify(moments.document.data)).toContain("diaryLineCount");
    const momentsText = await tool(token.secret, "insight", "insights.list", {
      where: { month: { $eq: "2026-11" }, asOf: { $eq: TODAY } },
      include: ["moments", "diary"],
    });
    expect(JSON.stringify(momentsText.document.data)).toContain("비밀 일기 글");
    // the day's memo is a text of the day; a plan's is answered as it is
    await as(api, p.cookie).write("POST", "/v1/days/2026-11-20/memo", {
      text: "비밀 메모 글",
      today: TODAY,
    });
    const memo = await tool(token.secret, "record", "days.get", { id: "2026-11-20" });
    expect(memo.text).not.toContain("비밀 메모 글");
    expect(memo.document.data).toHaveProperty("memoLength", 7);
    const withMemo = await tool(token.secret, "record", "days.get", {
      id: "2026-11-20",
      include: ["memo"],
    });
    expect(withMemo.document.data).toHaveProperty("memo", "비밀 메모 글");
    await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "메모 있는 일정",
      memo: "일정의 메모",
      placement: { kind: "date", on: "2026-11-13" },
    });
    expect((await tool(token.secret, "schedule", "plan-items.list", MONTH)).text).toContain(
      "일정의 메모",
    );
    // the HTTP contract is as it was
    expect((await as(api, p.cookie).get("/v1/days/2026-11-20")).body.data.diary).toBe(
      "비밀 일기 글",
    );
  });

  test("mcp.records.04: a field that is not allowed is named, and no operation gives a photo file or the bundle", async () => {
    const p = await person(api, boss, "mc4x");
    const token = await issued(p.cookie, "read");
    const bad = await tool(token.secret, "schedule", "plan-items.list", {
      where: { secret: { $eq: "x" } },
    });
    expect(bad.isError).toBe(true);
    expect(bad.document.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/secret" });
    const wrong = await tool(token.secret, "record", "days.list", { include: ["mood"] });
    expect(wrong.document.error?.code).toBe("QUERY_INVALID");
    // the state of an export is readable; no operation gives its bundle
    const exportId = `exp_${uuid7()}`;
    const asked = await tool((await issued(p.cookie, "write")).secret, "data", "exports.create", {
      id: exportId,
    });
    expect(asked.document.data).toMatchObject({ id: exportId, state: "pending" });
    const state = await tool(token.secret, "data", "exports.get", { id: exportId });
    expect(state.document.data).toHaveProperty("state", "pending");
  });
});

describe("writing", () => {
  test("mcp.records.05: a plan written by a client is in the app, and once for a key", async () => {
    const p = await person(api, boss, "mc3");
    const token = await issued(p.cookie, "write");
    const key = uuid7();
    const first = await create(token.secret, "에이전트가 적음", "2026-11-12", key);
    expect(first.isError).toBe(false);
    expect(first.document.ok).toBe(true);
    const again = await tool(token.secret, "schedule", "plan-items.create", {
      id: idOf(first),
      title: "에이전트가 적음",
      placement: { kind: "date", on: "2026-11-12" },
      operation: key,
    });
    expect(again.document.ok).toBe(true);
    const month = (await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items;
    expect(month.map((item: { title: string }) => item.title)).toEqual(["에이전트가 적음"]);
    // the actor in the journal is the token's number
    expect(await actorsOf(api, p.id)).toEqual([token.id]);
  });

  test("mcp.records.06: no key, no day, or no confirmation writes nothing", async () => {
    const p = await person(api, boss, "mc6");
    const token = await issued(p.cookie, "write");
    const first = await create(token.secret, "지울 것", "2026-11-12");
    // a write without its key
    const noKey = await tool(token.secret, "schedule", "plan-items.create", {
      id: itemId(),
      title: "키 없음",
      placement: { kind: "date", on: "2026-11-12" },
    });
    expect(noKey.isError).toBe(true);
    expect(noKey.document.error).toMatchObject({ code: "INPUT_INVALID", field: "/operation" });
    // a write that needs today, without it
    const noDay = await tool(token.secret, "record", "days.line", {
      id: "2026-11-20",
      text: "오늘이 없음",
      operation: uuid7(),
    });
    expect(noDay.isError).toBe(true);
    expect(noDay.document.error?.code).toBe("INPUT_INVALID");
    expect((await as(api, p.cookie).query("/v1/days", {})).body.data.items).toEqual([]);
    // what cannot be undone, without the confirmation
    const id = idOf(first);
    const bare = await tool(token.secret, "schedule", "plan-items.delete", {
      id,
      operation: uuid7(),
    });
    expect(bare.isError).toBe(true);
    expect(bare.document.error).toMatchObject({ code: "INPUT_INVALID", field: "/confirm" });
    expect((await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items).toHaveLength(
      1,
    );
    const confirmed = await tool(token.secret, "schedule", "plan-items.delete", {
      id,
      operation: uuid7(),
      confirm: true,
    });
    expect(confirmed.document.ok).toBe(true);
    expect((await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items).toEqual([]);
  });

  test("record.emotions.38: deleting an emotion over MCP is refused without the confirmation and done with it", async () => {
    const p = await person(api, boss, "mc8");
    const token = await issued(p.cookie, "write");
    const id = `emo_${uuid7()}`;
    await as(api, p.cookie).write("POST", "/v1/emotions", {
      id,
      name: "몽글몽글",
      emoji: "🫧",
      today: TODAY,
    });
    const listed = async () =>
      (await as(api, p.cookie).get("/v1/emotions")).body.data.items.find(
        (each: { id: string }) => each.id === id,
      );
    const bare = await tool(token.secret, "record", "emotions.delete", {
      id,
      today: TODAY,
      operation: uuid7(),
    });
    expect(bare.isError).toBe(true);
    expect(bare.document.error).toMatchObject({ code: "INPUT_INVALID", field: "/confirm" });
    expect((await listed())?.deleted).toBeUndefined();
    const confirmed = await tool(token.secret, "record", "emotions.delete", {
      id,
      today: TODAY,
      operation: uuid7(),
      confirm: true,
    });
    expect(confirmed.document.ok).toBe(true);
    expect(await listed()).toMatchObject({ name: "몽글몽글", deleted: true });
  });

  test("mcp.records.07: a wrong operation is told what the operations are, and nothing of the server's inside is in an answer", async () => {
    const p = await person(api, boss, "mc4");
    const token = await issued(p.cookie, "write");
    const unknown = await tool(token.secret, "schedule", "plan-items.explode", {});
    expect(unknown.isError).toBe(true);
    expect(unknown.document.error).toMatchObject({ code: "QUERY_INVALID", field: "/op" });
    expect(unknown.document.error?.expected).toContain("plan-items.create");
    const noTool = await rpc(token.secret, "tools/call", {
      name: "photos",
      arguments: { op: "x" },
    });
    expect(noTool.text).toMatch(/photos/);
    expect(
      noTool.body.error ?? Schema.decodeUnknownSync(ToolResult)(noTool.body.result).isError,
    ).toBeTruthy();
    const missing = await create(token.secret, "", "2026-11-12");
    expect(missing.isError).toBe(true);
    const strangeField = await tool(token.secret, "schedule", "plan-items.create", {
      id: itemId(),
      title: "t",
      placement: { kind: "date", on: "2026-11-12" },
      operation: uuid7(),
      secret: "x",
    });
    expect(strangeField.isError).toBe(true);
    for (const answer of [unknown, missing, strangeField])
      expect(answer.text).not.toMatch(/stack|at .*\.ts|sqlite|SELECT/i);
    expect((await rpc(token.secret, "unknown/method")).body.error?.code).toBe(-32601);
  });
});

describe("permissions", () => {
  test("mcp.records.08: a read-only token cannot write and nothing is written, and a token of an operator reads only his own records", async () => {
    const p = await person(api, boss, "mc5");
    const reader = await issued(p.cookie, "read");
    const denied = await create(reader.secret, "읽기 token으로 씀");
    expect(denied.status).toBe(403);
    expect(denied.isError).toBe(true);
    expect(denied.document.error?.code).toBe("ACCESS_DENIED");
    expect((await as(api, p.cookie).query("/v1/plan-items", MONTH)).body.data.items).toEqual([]);
    expect((await tool(reader.secret, "schedule", "plan-items.list", MONTH)).isError).toBe(false);
    const writer = await issued(p.cookie, "write");
    expect((await tool(writer.secret, "account", "whoami")).document.data).toHaveProperty(
      "id",
      p.id,
    );
    // an operator's token is not an operator's: only his own records
    const bossToken = await issued(boss, "write");
    expect((await tool(bossToken.secret, "account", "whoami")).document.data).toHaveProperty(
      "operator",
      false,
    );
    expect(
      (await tool(bossToken.secret, "schedule", "plan-items.list", MONTH)).document.data,
    ).toHaveProperty("items", []);
  });
});

describe("revoking", () => {
  test("mcp.records.09: a revoked token is 401 from the next request", async () => {
    const p = await person(api, boss, "mc9");
    const token = await issued(p.cookie, "write");
    expect((await rpc(token.secret, "tools/list")).status).toBe(200);
    expect((await as(api, p.cookie).write("DELETE", `/v1/tokens/${token.id}`)).status).toBe(200);
    const after = await rpc(token.secret, "tools/list");
    expect(after.status).toBe(401);
    expect(after.body.error?.message).toContain("settings of the app");
  });
});

describe("the order of a list from an agent (D100)", () => {
  test("schedule.list-order.17: the schedule tool reads and puts a list in order, and the CLI has the same two commands", async () => {
    const p = await person(api, boss, "mclo");
    const token = await issued(p.cookie, "write");
    const [a, b] = [
      idOf(await create(token.secret, "가", "2026-11-26")),
      idOf(await create(token.secret, "나", "2026-11-26")),
    ];
    const put = await tool(token.secret, "schedule", "list-orders.reorder", {
      list: "day:2026-11-26",
      order: [b, a],
      today: TODAY,
      operation: uuid7(),
    });
    expect(put.document.data).toEqual({ list: "day:2026-11-26", order: [b, a] });
    const read = await tool(token.secret, "schedule", "list-orders.list", {
      where: { list: "day:2026-11-26" },
    });
    expect(read.document.data).toHaveProperty("items", [{ list: "day:2026-11-26", order: [b, a] }]);
    const twice = await tool(token.secret, "schedule", "list-orders.reorder", {
      list: "day:2026-11-26",
      order: [a, a],
      today: TODAY,
      operation: uuid7(),
    });
    expect(twice.document.error?.code).toBe("INPUT_INVALID");
    const cli = readFileSync(
      new URL("../../../docs/cli/nabom.cli.json", import.meta.url).pathname,
      "utf8",
    );
    expect(cli).toContain('"list-order list"');
    expect(cli).toContain('"list-order reorder"');
  });
});
