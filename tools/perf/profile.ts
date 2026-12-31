/**
 * `bun tools/perf/profile.ts [events]`: where the CPU of the data jobs goes, on a bundle of the size asked for. It makes a
 * person with a history (plans, some done, some moved, a routine with stickers, lines and diaries), exports it step by
 * step, previews the bundle as another person and restores it step by step, and prints the CPU time of each step. This
 * is node's CPU, not workerd's (the numbers differ, the proportions do not): the Worker's own numbers are measured on the
 * dev Worker (`docs/architecture/measurements/increment-9.md`). `--out <file>` keeps the bundle for `tools/perf/dev-preview.ts`.
 */
import { writeFileSync } from "node:fs";
import { Schema } from "effect";
import { signInAs, startApi } from "../test-support/api.ts";

const events = Number(process.argv[2] ?? 1000);
const out = process.argv.includes("--out")
  ? process.argv[process.argv.indexOf("--out") + 1]
  : undefined;

let tick = 0;
const uuid7 = (): string => {
  const time = (Date.now() + tick++).toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

const api = await startApi();
const boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
const call = async (cookie: string, method: string, path: string, body?: unknown) => {
  const response = await fetch(`${api.url}${path}`, {
    method,
    headers: {
      cookie,
      "content-type": "application/json",
      ...(method === "POST" || method === "PATCH" || method === "DELETE"
        ? { "idempotency-key": uuid7() }
        : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, text: await response.text() };
};
const invite = async (name: string) => {
  const email = `${name}@example.com`;
  await call(boss, "POST", "/v1/invites", { id: `inv_${uuid7()}`, email });
  return { id: `usr_${name}`, cookie: await signInAs(api.db, { id: `usr_${name}`, email }) };
};

const source = await invite("src");
const today = "2026-11-25";
const started = performance.now();
let written = 0;
const routine = `rtn_${uuid7()}`;
await call(source.cookie, "POST", "/v1/routines", {
  id: routine,
  name: "운동",
  color: "green",
  days: [1, 3, 5],
  today: "2026-01-05",
});
written += 1;
let day = 0;
while (written < events) {
  const date = new Date(Date.UTC(2026, 0, 1 + (day % 300))).toISOString().slice(0, 10);
  day += 1;
  const id = `itm_${uuid7()}`;
  const made = await call(source.cookie, "POST", "/v1/plan-items", {
    id,
    title: `일정 ${day} 병원 가기와 장보기`,
    placement: { kind: "date", on: date },
  });
  written += 1;
  if (made.status !== 200) throw new Error(made.text);
  if (day % 3 === 0) {
    await call(source.cookie, "POST", `/v1/plan-items/${id}/complete`, { today });
    written += 1;
  }
  if (day % 7 === 0) {
    await call(source.cookie, "POST", `/v1/days/${date}/line`, { text: "한 줄 기록입니다", today });
    written += 1;
  }
  if (day % 11 === 0) {
    await call(source.cookie, "POST", `/v1/days/${date}/diary`, {
      text: "오늘의 일기\n두 번째 줄\n".repeat(5),
      today,
    });
    written += 1;
  }
}
console.log(`seeded ~${written} events in ${Math.round(performance.now() - started)} ms`);

const cpu = async <A>(what: string, run: () => Promise<A>): Promise<A> => {
  const before = process.cpuUsage();
  const result = await run();
  const used = process.cpuUsage(before);
  console.log(
    `${what.padEnd(34)} cpu ${((used.user + used.system) / 1000).toFixed(1).padStart(7)} ms`,
  );
  return result;
};

const exportId = `exp_${uuid7()}`;
await call(source.cookie, "POST", "/v1/exports", { id: exportId });
const steps: Array<number> = [];
for (;;) {
  const before = process.cpuUsage();
  const more = await api.advanceJob(source.id, exportId);
  const used = process.cpuUsage(before);
  steps.push((used.user + used.system) / 1000);
  if (!more) break;
}
const bundle = await (
  await fetch(`${api.url}/v1/exports/${exportId}/bundle`, { headers: { cookie: source.cookie } })
).text();
console.log(`export steps ${steps.length}: ${steps.map((ms) => ms.toFixed(1)).join(" ")}`);
console.log(`bundle ${bundle.length} bytes`, bundle.slice(0, 120));
if (out !== undefined) writeFileSync(out, bundle);

const target = await invite("dst");
const importId = `imp_${uuid7()}`;
// the first request is cold in node too: ask twice with other ids so that the second is the one measured
const warm = await invite("warm");
await fetch(`${api.url}/v1/imports?id=imp_${uuid7()}`, {
  method: "POST",
  headers: { cookie: warm.cookie, "content-type": "application/json" },
  body: bundle,
});
const isPreviewed = Schema.is(
  Schema.Struct({ ok: Schema.Literal(true), data: Schema.Struct({ planDigest: Schema.String }) }),
);
const preview: unknown = await cpu("preview", async () =>
  (
    await fetch(`${api.url}/v1/imports?id=${importId}`, {
      method: "POST",
      headers: { cookie: target.cookie, "content-type": "application/json" },
      body: bundle,
    })
  ).json(),
);
if (!isPreviewed(preview)) throw new Error(JSON.stringify(preview));
await call(target.cookie, "POST", `/v1/imports/${importId}/apply`, {
  planDigest: preview.data.planDigest,
  confirmOtherAccount: true,
  today,
});
const restore: Array<number> = [];
for (;;) {
  const before = process.cpuUsage();
  const more = await api.advanceJob(target.id, importId);
  const used = process.cpuUsage(before);
  restore.push((used.user + used.system) / 1000);
  if (!more) break;
}
const sorted = restore.toSorted((a, b) => a - b);
console.log(
  `restore steps ${restore.length}: first ${restore
    .slice(0, 4)
    .map((ms) => ms.toFixed(1))
    .join(" ")} ... last ${restore
    .slice(-3)
    .map((ms) => ms.toFixed(1))
    .join(
      " ",
    )} | median ${sorted[Math.floor(sorted.length / 2)]?.toFixed(1)} max ${sorted.at(-1)?.toFixed(1)}`,
);
await api.close();
