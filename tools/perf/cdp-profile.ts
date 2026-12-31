/**
 * `bun tools/perf/cdp-profile.ts <status|whoami|write|query|mcp-list|mcp-call|preview|restore|export> <out.cpuprofile> <cookie file> [bundle file]`: a V8 CPU
 * profile of the Worker running in workerd as `tools/perf/restart-local.sh` starts it (port 18911, inspector 9229; its
 * D1 and R2 are local files, so what the profile shows is the Worker's own code, not the network). The profile is taken
 * through the inspector (the DevTools protocol) while the scenario runs; read it with `tools/perf/profile-report.py`
 * or open it in DevTools.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Schema } from "effect";

const [scenario, out, cookieFile, bundleFile] = process.argv.slice(2);
if (scenario === undefined || out === undefined || cookieFile === undefined) {
  console.error(
    "usage: bun tools/perf/cdp-profile.ts <status|whoami|write|query|mcp-list|mcp-call|preview|restore|export> <out> <cookie file> [bundle]",
  );
  process.exit(2);
}
const base = "http://localhost:18911";
const cookie = readFileSync(cookieFile, "utf8").trim();
const uuid7 = (): string => {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};
const today = new Date().toISOString().slice(0, 10);
const call = async (method: string, path: string, body?: unknown): Promise<unknown> =>
  (
    await fetch(`${base}${path}`, {
      method,
      headers: {
        cookie,
        ...(body === undefined
          ? {}
          : { "content-type": "application/json", "idempotency-key": uuid7() }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  ).json();

const targets = (await (await fetch("http://localhost:9229/json")).json()) as Array<{
  webSocketDebuggerUrl: string;
}>;
const socket = new WebSocket(targets[0]?.webSocketDebuggerUrl ?? "");
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
let id = 0;
const pending = new Map<number, (value: unknown) => void>();
socket.addEventListener("message", (event) => {
  const message = decodeMessage(String(event.data));
  if (message.id !== undefined) pending.get(message.id)?.(message.result);
});
const decodeMessage = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      id: Schema.optionalKey(Schema.Int),
      result: Schema.optionalKey(Schema.Unknown),
    }),
  ),
);
const send = (method: string, params: object = {}) =>
  new Promise<unknown>((resolve) => {
    id += 1;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });

const until = async (ask: () => Promise<boolean>) => {
  for (let n = 0; n < 400; n += 1) {
    if (await ask()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("did not end");
};
const decodeJob = Schema.decodeUnknownSync(
  Schema.Struct({ data: Schema.Struct({ state: Schema.String }) }),
);
/** The state of an export or an import, as its `get` answers it. */
const stateOf = async (path: string) => decodeJob(await call("GET", path)).data.state;

// `COLD=1` profiles the very first requests of a fresh isolate; otherwise a first request is made before the profile
// starts, so that what the profile shows is a warm Worker. `COUNT` repeats a request scenario.
const cold = process.env["COLD"] === "1";
const count = Number(process.env["COUNT"] ?? 100);
if (!cold) {
  await call("GET", "/v1/whoami");
  await call("POST", "/v1/plan-items", {
    id: `itm_${uuid7()}`,
    title: "warm",
    placement: { kind: "date", on: today },
  });
}
const bearer =
  process.env["TOKEN"] === undefined
    ? {}
    : {
        authorization: `Bearer ${process.env["TOKEN"]}`,
        accept: "application/json, text/event-stream",
      };
const mcp = (body: unknown) =>
  fetch(`${base}/mcp`, {
    method: "POST",
    headers: { ...bearer, "content-type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.text());
const files = bundleFile === undefined ? "" : readFileSync(bundleFile, "utf8");
const importId = `imp_${uuid7()}`;

await send("Profiler.enable");
await send("Profiler.setSamplingInterval", { interval: 100 });
await send("Profiler.start");
if (scenario === "status") {
  for (let n = 0; n < count; n += 1) await fetch(`${base}/v1/status`).then((r) => r.text());
} else if (scenario === "whoami") {
  for (let n = 0; n < count; n += 1) await call("GET", "/v1/whoami");
} else if (scenario === "query") {
  for (let n = 0; n < count; n += 1)
    await call("QUERY", "/v1/plan-items", {
      where: { on: { $gte: `${today.slice(0, 8)}01`, $lte: `${today.slice(0, 8)}28` } },
    });
} else if (scenario === "mcp-list") {
  for (let n = 0; n < count; n += 1) await mcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
} else if (scenario === "mcp-call") {
  for (let n = 0; n < count; n += 1)
    await mcp({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "schedule", arguments: { op: "plan-items.list", args: {} } },
    });
} else if (scenario === "write") {
  for (let n = 0; n < count; n += 1)
    await call("POST", "/v1/plan-items", {
      id: `itm_${uuid7()}`,
      title: `일정 ${n} 병원 가기`,
      placement: { kind: "date", on: today },
    });
} else if (scenario === "preview") {
  const answer = await (
    await fetch(`${base}/v1/imports?id=${importId}`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: files,
    })
  ).json();
  console.log(JSON.stringify(answer).slice(0, 160));
} else if (scenario === "restore") {
  const preview = await (
    await fetch(`${base}/v1/imports?id=${importId}`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: files,
    })
  ).json();
  await call("POST", `/v1/imports/${importId}/apply`, {
    planDigest: (preview as { data: { planDigest: string } }).data.planDigest,
    confirmOtherAccount: true,
    today,
  });
  await until(async () => ["done", "failed"].includes(await stateOf(`/v1/imports/${importId}`)));
  console.log("restore", await stateOf(`/v1/imports/${importId}`));
} else {
  const exportId = `exp_${uuid7()}`;
  await call("POST", "/v1/exports", { id: exportId });
  await until(async () => (await stateOf(`/v1/exports/${exportId}`)) === "ready");
}
const stopped = (await send("Profiler.stop")) as { profile: unknown };
writeFileSync(out, JSON.stringify(stopped.profile));
socket.close();
console.log(`profile of ${scenario} in ${out}`);
