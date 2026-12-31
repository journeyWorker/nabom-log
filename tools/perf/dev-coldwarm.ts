/**
 * `bun tools/perf/dev-coldwarm.ts <dev url> <cookie file> [idle seconds]`: the same few requests asked in a fixed order,
 * first on a cold Worker (right after a deploy, or after `idle seconds` of nothing), then repeated warm, for `cf
 * observability tail` to measure (`tools/perf/tail-sequence.py` prints them in order). Refuses anything that is not the dev Worker.
 */
import { readFileSync } from "node:fs";
import { Schema } from "effect";

const [base, cookieFile, idle] = process.argv.slice(2);
if (base === undefined || cookieFile === undefined) {
  console.error("usage: bun tools/perf/dev-coldwarm.ts <dev url> <cookie file> [idle seconds]");
  process.exit(2);
}
if (new URL(base).hostname.endsWith("chorok.day")) process.exit(2);
const cookie = readFileSync(cookieFile, "utf8").trim();
const uuid7 = (): string => {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};
const day = new Date().toISOString().slice(0, 10);
const get = async (path: string, init: RequestInit = {}): Promise<unknown> =>
  (await fetch(`${base}${path}`, init)).json();
const as = { headers: { cookie } };
const post = (path: string, body: unknown, key = true) =>
  get(path, {
    method: "POST",
    headers: {
      cookie,
      "content-type": "application/json",
      ...(key ? { "idempotency-key": uuid7() } : {}),
    },
    body: JSON.stringify(body),
  });

const Tokens = Schema.Struct({
  data: Schema.Struct({ items: Schema.Array(Schema.Struct({ id: Schema.String })) }),
});
const Token = Schema.Struct({
  data: Schema.Struct({ id: Schema.String, secret: Schema.String }),
});
const tokens = Schema.decodeUnknownSync(Tokens)(await get("/v1/tokens", as));
for (const token of tokens.data.items)
  await get(`/v1/tokens/${token.id}`, { method: "DELETE", headers: { cookie } });
const made = Schema.decodeUnknownSync(Token)(
  await post("/v1/tokens", { id: `tok_${uuid7()}`, name: "coldwarm", mode: "write" }, false),
);
const bearer = {
  authorization: `Bearer ${made.data.secret}`,
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};
const mcp = (body: unknown) =>
  fetch(`${base}/mcp`, { method: "POST", headers: bearer, body: JSON.stringify(body) }).then((r) =>
    r.text(),
  );

const round = async () => {
  await get("/v1/status");
  await get("/v1/whoami", as);
  await post("/v1/plan-items", {
    id: `itm_${uuid7()}`,
    title: "콜드 웜",
    placement: { kind: "date", on: day },
  });
  await get("/v1/plan-items", {
    method: "QUERY",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      where: { on: { $gte: `${day.slice(0, 8)}01`, $lte: `${day.slice(0, 8)}28` } },
    }),
  });
  await mcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  await mcp({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "schedule", arguments: { op: "plan-items.list", args: {} } },
  });
};
if (idle !== undefined) await new Promise((resolve) => setTimeout(resolve, Number(idle) * 1000));
console.log("round 1 (cold)");
await round();
console.log("rounds 2-16 (warm)");
for (let n = 0; n < 15; n += 1) await round();
await get(`/v1/tokens/${made.data.id}`, { method: "DELETE", headers: { cookie } });
