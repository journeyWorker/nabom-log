/**
 * `bun tools/dev-verify.ts <url> <cookie-file>`: what the DEV Worker does on Cloudflare's workerd, asked over HTTP:
 * the status and the 401s, a token, an export that the Workflow carries from `pending` to `ready` and its bundle, a
 * restore of that bundle into another person, and MCP through the official SDK client. The cookie file is made by
 * `tools/dev-session.ts`. It prints what it saw and how long each step took, never a secret.
 */
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Schema } from "effect";

const [base, cookieFile] = process.argv.slice(2);
if (base === undefined || cookieFile === undefined) {
  console.error("usage: bun tools/dev-verify.ts <url> <cookie-file> [<second-cookie-file>]");
  process.exit(2);
}
// this tool makes people, tokens and exports: it runs against the DEV Worker and nothing else
if (new URL(base).hostname.endsWith("chorok.day")) {
  console.error(`dev-verify refuses ${base}: it is for the dev Worker, never production`);
  process.exit(2);
}
const built = (await (await fetch(`${base}/v1/status`)).json()) as { data?: { build?: string } };
if (built.data?.build !== "dev") {
  console.error(
    `dev-verify refuses ${base}: /v1/status says build "${built.data?.build}", not "dev"`,
  );
  process.exit(2);
}
const secondFile = process.argv[4];
const cookie = readFileSync(cookieFile, "utf8").trim();

const uuid7 = (): string => {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

interface Answer {
  readonly status: number;
  readonly body: unknown;
}

/** What this reads of the answers. */
const Tokens = Schema.decodeUnknownSync(
  Schema.Struct({
    data: Schema.Struct({
      items: Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String })),
    }),
  }),
);
const Token = Schema.Struct({ data: Schema.Struct({ secret: Schema.String }) });
const Pending = Schema.Struct({ data: Schema.Struct({ state: Schema.Literal("pending") }) });
const Job = Schema.decodeUnknownSync(
  Schema.Struct({ data: Schema.Struct({ state: Schema.String }) }),
);
const Plans = Schema.decodeUnknownSync(
  Schema.Struct({ data: Schema.Struct({ items: Schema.Array(Schema.Unknown) }) }),
);

const call = async (
  method: string,
  path: string,
  who: string | undefined,
  body?: unknown,
  key = true,
): Promise<Answer> => {
  const started = performance.now();
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(who === undefined ? {} : { cookie: who }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(key && method !== "GET" && method !== "QUERY" ? { "idempotency-key": uuid7() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  console.log(
    `  ${method} ${path} -> ${response.status} in ${Math.round(performance.now() - started)} ms`,
  );
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
};
const expect = (what: string, ok: boolean): void => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) process.exitCode = 1;
};
const until = async (what: string, ask: () => Promise<boolean>, seconds = 150): Promise<number> => {
  const started = performance.now();
  while (performance.now() - started < seconds * 1000) {
    if (await ask()) return Math.round(performance.now() - started);
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  console.log(`FAIL ${what}: not done in ${seconds} s`);
  process.exitCode = 1;
  return -1;
};

console.log("1. status and the 401s");
expect("GET /v1/status is 200", (await call("GET", "/v1/status", undefined)).status === 200);
expect(
  "GET /v1/whoami with no login is 401",
  (await call("GET", "/v1/whoami", undefined)).status === 401,
);
expect(
  "POST /mcp with no token is 401",
  (await fetch(`${base}/mcp`, { method: "POST" })).status === 401,
);

console.log("2. a token, some records, and MCP through the SDK client");
const who = await call("GET", "/v1/whoami", cookie);
expect("whoami with the session", who.status === 200);
// a person has five tokens at most: the ones an earlier run left are revoked first
const earlier = await call("GET", "/v1/tokens", cookie);
for (const token of Tokens(earlier.body).data.items)
  if (token.name === "dev-verify")
    await call("DELETE", `/v1/tokens/${token.id}`, cookie, undefined, false);
const made = await call(
  "POST",
  "/v1/tokens",
  cookie,
  { id: `tok_${uuid7()}`, name: "dev-verify", mode: "write" },
  false,
);
expect("a token is made", made.status === 200 && Schema.is(Token)(made.body));
const { secret } = Schema.decodeUnknownSync(Token)(made.body).data;
const day = new Date().toISOString().slice(0, 10);
const client = new Client({ name: "dev-verify", version: "1" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${secret}` } },
  }),
);
const listed = await client.listTools();
expect(
  "tools/list names the plugins",
  listed.tools
    .map((tool) => tool.name)
    .toSorted()
    .join(",") === "account,app,data,insight,record,routine,schedule",
);
for (let n = 0; n < 3; n += 1) {
  const created = await client.callTool({
    name: "schedule",
    arguments: {
      op: "plan-items.create",
      args: {
        id: `itm_${uuid7()}`,
        title: `dev ${n}`,
        placement: { kind: "date", on: day },
        operation: uuid7(),
      },
    },
  });
  expect(`MCP plan-items.create ${n}`, created.isError !== true);
}
await call("POST", `/v1/days/${day}/line`, cookie, { text: "dev 한 줄", today: day });
await call("POST", `/v1/days/${day}/diary`, cookie, { text: "dev 일기", today: day });
const read = await client.callTool({
  name: "schedule",
  arguments: { op: "plan-items.list", args: {} },
});
const readText = JSON.stringify(read.content);
expect("MCP plan-items.list reads the three", (readText.match(/dev \d/g) ?? []).length >= 3);
const days = await client.callTool({ name: "record", arguments: { op: "days.list", args: {} } });
expect(
  "MCP days.list gives lengths, not the texts",
  !JSON.stringify(days.content).includes("dev 일기") &&
    JSON.stringify(days.content).includes("diaryLength"),
);
await client.close();
const viaToken = await fetch(`${base}/v1/plan-items`, {
  headers: { authorization: `Bearer ${secret}` },
});
expect("the token reads over HTTP too", viaToken.status === 200);

console.log("3. an export through the Workflow");
const exportId = `exp_${uuid7()}`;
const asked = await call("POST", "/v1/exports", cookie, { id: exportId }, false);
expect("the export is asked for (pending)", asked.status === 200 && Schema.is(Pending)(asked.body));
const tookMs = await until("the export is ready", async () => {
  const state = await call("GET", `/v1/exports/${exportId}`, cookie);
  return Job(state.body).data.state === "ready";
});
console.log(`  the Workflow took ${tookMs} ms from asked to ready`);
const bundle = await fetch(`${base}/v1/exports/${exportId}/bundle`, { headers: { cookie } });
const bundleText = await bundle.text();
expect(
  "the bundle is received",
  bundle.status === 200 && bundleText.includes('"format":"nabom-log/export/1"'),
);
expect(
  "the bundle holds the events",
  bundleText.includes("schedule/ItemAdded") && bundleText.includes("record/DiarySaved"),
);
const calendar = await fetch(`${base}/v1/exports/${exportId}/calendar`, { headers: { cookie } });
expect(
  "the calendar file is received",
  calendar.status === 200 && (await calendar.text()).startsWith("BEGIN:VCALENDAR"),
);

if (secondFile !== undefined) {
  console.log("4. a restore into another person through the Workflow");
  const other = readFileSync(secondFile, "utf8").trim();
  const importId = `imp_${uuid7()}`;
  const preview = await fetch(`${base}/v1/imports?id=${importId}`, {
    method: "POST",
    headers: { cookie: other, "content-type": "application/json" },
    body: bundleText,
  });
  const previewBody = (await preview.json()) as { data: { planDigest: string } };
  expect("the preview is made", preview.status === 200);
  const applied = await call(
    "POST",
    `/v1/imports/${importId}/apply`,
    other,
    {
      planDigest: previewBody.data.planDigest,
      confirmOtherAccount: true,
      today: day,
    },
    false,
  );
  expect("the restore starts", applied.status === 200);
  const restoredMs = await until("the restore is done", async () => {
    const state = await call("GET", `/v1/imports/${importId}`, other);
    return Job(state.body).data.state === "done";
  });
  console.log(`  the Workflow took ${restoredMs} ms from apply to done`);
  const items = await call("QUERY", "/v1/plan-items", other, { where: {} });
  expect(
    "the other person has the plans",
    (JSON.stringify(Plans(items.body).data.items).match(/dev \d/g) ?? []).length >= 3,
  );
}
console.log(`export id ${exportId}`);
