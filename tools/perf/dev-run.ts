/**
 * `bun tools/perf/dev-run.ts <dev url> <cookie-a> <cookie-b> <bundle file>`: the jobs of the data plugin on the DEV
 * Worker, with a bundle of a known size, for `cf observability tail` to measure: person B previews the bundle (one request),
 * restores it (a Workflow instance) and person A... both then export (a Workflow instance each). It prints the wall time
 * of each and never a secret. Refuses anything that is not the dev Worker.
 */
import { readFileSync } from "node:fs";
import { Schema } from "effect";

const [base, cookieAFile, cookieBFile, bundleFile] = process.argv.slice(2);
if (
  base === undefined ||
  cookieAFile === undefined ||
  cookieBFile === undefined ||
  bundleFile === undefined
) {
  console.error("usage: bun tools/perf/dev-run.ts <dev url> <cookie-a> <cookie-b> <bundle>");
  process.exit(2);
}
if (new URL(base).hostname.endsWith("chorok.day")) {
  console.error("dev-run is for the dev Worker only");
  process.exit(2);
}
const built = (await (await fetch(`${base}/v1/status`)).json()) as { data?: { build?: string } };
if (built.data?.build !== "dev") {
  console.error(`dev-run refuses ${base}: its build is not "dev"`);
  process.exit(2);
}
const cookieA = readFileSync(cookieAFile, "utf8").trim();
const cookieB = readFileSync(cookieBFile, "utf8").trim();
const bundle = readFileSync(bundleFile, "utf8");

const uuid7 = (): string => {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};
const today = new Date().toISOString().slice(0, 10);
const call = async (method: string, path: string, cookie: string, body?: unknown) =>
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
const decodeJob = Schema.decodeUnknownSync(
  Schema.Struct({ data: Schema.Struct({ state: Schema.String }) }),
);
/** The state of an export or an import, as its `get` answers it. */
const stateOf = async (path: string, cookie: string) =>
  decodeJob(await call("GET", path, cookie)).data.state;
const isPreviewed = Schema.is(
  Schema.Struct({
    ok: Schema.Literal(true),
    data: Schema.Struct({ planDigest: Schema.String, adds: Schema.Unknown }),
  }),
);
const until = async (what: string, ask: () => Promise<boolean>): Promise<number> => {
  const started = performance.now();
  while (performance.now() - started < 280_000) {
    if (await ask()) return Math.round(performance.now() - started);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error(`${what} did not end in time`);
};

const importId = `imp_${uuid7()}`;
let started = performance.now();
const preview: unknown = await (
  await fetch(`${base}/v1/imports?id=${importId}`, {
    method: "POST",
    headers: { cookie: cookieB, "content-type": "application/json" },
    body: bundle,
  })
).json();
if (!isPreviewed(preview)) throw new Error(JSON.stringify(preview));
console.log(
  `preview ${Math.round(performance.now() - started)} ms wall, adds ${JSON.stringify(preview.data.adds)}`,
);
await call("POST", `/v1/imports/${importId}/apply`, cookieB, {
  planDigest: preview.data.planDigest,
  confirmOtherAccount: true,
  today,
});
const restored = await until(
  "the restore",
  async () => (await stateOf(`/v1/imports/${importId}`, cookieB)) === "done",
);
console.log(`restore: apply to done ${restored} ms wall`);

for (const [name, cookie] of [
  ["A", cookieA],
  ["B", cookieB],
] as const) {
  const exportId = `exp_${uuid7()}`;
  await call("POST", "/v1/exports", cookie, { id: exportId });
  const took = await until(
    "the export",
    async () => (await stateOf(`/v1/exports/${exportId}`, cookie)) === "ready",
  );
  console.log(`export of ${name}: ${took} ms wall`);
}
