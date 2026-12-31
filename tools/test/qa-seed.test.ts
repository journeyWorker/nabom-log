import { execFile } from "node:child_process";
import { join } from "node:path";
import { Schema } from "effect";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { startApi, type StartedApi } from "../test-support/api.ts";

const ROOT = join(import.meta.dirname, "../..");
let api: StartedApi;
beforeAll(async () => {
  api = await startApi({ qa: true });
});
afterAll(async () => {
  await api.close();
});

interface Ran {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** The seed as a process. Not `spawnSync`: the app it talks to runs in this process, which must stay free to answer. */
const run = (args: ReadonlyArray<string>): Promise<Ran> => {
  const { promise, resolve } = Promise.withResolvers<Ran>();
  execFile(
    "bun",
    ["tools/qa/seed.ts", ...args],
    { cwd: ROOT, encoding: "utf8" },
    (error, stdout, stderr) =>
      resolve({ status: typeof error?.code === "number" ? error.code : 0, stdout, stderr }),
  );
  return promise;
};
const seed = (...args: ReadonlyArray<string>) => run(["--url", api.url, ...args]);

const login = async (
  runId: string,
  persona: string,
  expected = 200,
  url = api.url,
): Promise<string> => {
  const response = await fetch(`${url}/api/qa/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ runId, persona }),
  });
  expect(response.status).toBe(expected);
  return response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");
};

/** What the assertions read of a listed record: each collection has its own few of these. */
const decodeListed = Schema.decodeUnknownSync(
  Schema.Struct({
    data: Schema.Struct({
      items: Schema.Array(
        Schema.Struct({
          name: Schema.optionalKey(Schema.String),
          title: Schema.optionalKey(Schema.String),
          outcome: Schema.optionalKey(Schema.String),
          movedTo: Schema.optionalKey(Schema.Unknown),
          diaryLength: Schema.optionalKey(Schema.Int),
        }),
      ),
    }),
  }),
);

const items = async (cookie: string, path: string, where: unknown = {}, url = api.url) => {
  const response = await fetch(`${url}${path}`, {
    method: "QUERY",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ where }),
  });
  return decodeListed(await response.json()).data.items;
};

test("account.qa-run.05 — the seed reports the registered addresses and fills only that run", async () => {
  const ran = await seed("--run", "Evidence");
  expect(ran.status, `${ran.stdout}\n${ran.stderr}`).toBe(0);

  const a = await login("evidence", "user-a");
  const routines = await items(a, "/v1/routines");
  expect(
    routines.map((routine) => String(routine.name)).toSorted((a, b) => a.localeCompare(b)),
  ).toEqual(
    ["물 마시기", "방 청소 십 분", "아침 스트레칭", "책 읽기", "산책"].toSorted((a, b) =>
      a.localeCompare(b),
    ),
  );
  const stickers = await items(a, "/v1/stickers");
  expect(stickers.length).toBeGreaterThan(40);
  // a postponement chain of three hops, a monthly check, a someday list
  const plans = await items(a, "/v1/plan-items", { on: { $gte: "2000-01-01" } });
  expect(plans.filter((plan) => plan.movedTo !== undefined).length).toBeGreaterThanOrEqual(3);
  expect(
    plans.some((plan) => plan.title === "집 사진 정리 마무리" && plan.outcome === "open"),
  ).toBe(true);
  const series = await items(a, "/v1/plan-series");
  expect(series.map((each) => String(each.title)).toSorted((a, b) => a.localeCompare(b))).toEqual([
    "관리비 이체 하기",
    "정기 점검",
  ]);
  const someday = await items(a, "/v1/plan-items", { placement: "someday" });
  expect(someday.map((plan) => plan.title)).toContain("자전거 배우기");
  const days = await items(a, "/v1/days");
  expect(days.length).toBeGreaterThanOrEqual(12);
  expect(days.some((day) => day.diaryLength !== undefined && day.diaryLength > 0)).toBe(true);
  expect((await items(a, "/v1/emotions")).some((emotion) => emotion.name === "보송보송")).toBe(
    true,
  );

  for (const persona of ["user-b", "empty", "user-a"]) {
    const who = await (
      await fetch(`${api.url}/v1/whoami`, { headers: { cookie: await login("evidence", persona) } })
    ).json<{ data: { email: string; operator: boolean } }>();
    expect(who.data.operator).toBe(persona === "user-b");
    expect(who.data.email).toBe(`qa-${persona}+evidence@qa.nabom.test`);
    expect(ran.stdout).toContain(`${persona}: ${who.data.email} 준비됨`);
  }
  expect(await items(await login("evidence", "empty"), "/v1/routines")).toEqual([]);

  // the history is dated by the days it was lived, not by the day it was seeded
  const oldest = await api.db
    .prepare("SELECT min(recorded_at) AS at FROM journal WHERE module = 'routine'")
    .first<{ at: number }>();
  expect(Date.now() - (oldest?.at ?? Date.now())).toBeGreaterThan(19 * 24 * 60 * 60 * 1000);

  const again = await seed("--run", "EVIDENCE", "--only", "user-a");
  expect(again.status).not.toBe(0);
  expect((await items(a, "/v1/routines")).length).toBe(5);
}, 240_000);

test("account.qa-run.06 — one refused write keeps that persona unready and fails the run", async () => {
  let writes = 0;
  const message = `seed write refused\n${"x".repeat(200)}`;
  const broken = await startApi({
    qa: true,
    intercept(request) {
      if (
        request.method === "POST" &&
        new URL(request.url).pathname.startsWith("/v1/") &&
        ++writes === 2
      )
        return Response.json({ error: { code: "SEED_WRITE_REFUSED", message } }, { status: 409 });
      return undefined;
    },
  });
  try {
    const ran = await run(["--url", broken.url, "--run", "failed", "--only", "user-a,empty"]);
    expect(ran.status).not.toBe(0);
    expect(ran.stdout).toContain("user-a: qa-user-a+failed@qa.nabom.test 실패");
    expect(ran.stdout).toContain("empty: qa-empty+failed@qa.nabom.test 준비됨");
    const diagnostic = ran.stderr.split("409 (SEED_WRITE_REFUSED): ")[1]?.split("\n")[0];
    expect(diagnostic).toBe(message.replace("\n", " ").slice(0, 160));
    expect(await login("failed", "user-a", 409, broken.url)).toBe("");
    const ready = await login("failed", "empty", 200, broken.url);
    expect(await items(ready, "/v1/routines", {}, broken.url)).toEqual([]);
  } finally {
    await broken.close();
  }
});

test("account.qa-run.06 — reports the server's registration error code", async () => {
  const blocked = await startApi({
    qa: true,
    intercept: (request) =>
      request.method === "POST" && new URL(request.url).pathname.endsWith("/personas/empty")
        ? Response.json({ error: "QA_REGISTRATION_FAILED" }, { status: 502 })
        : undefined,
  });
  try {
    const ran = await run(["--url", blocked.url, "--run", "blocked", "--only", "empty"]);
    expect(ran.status).toBe(1);
    expect(ran.stdout).toContain("empty: 실패");
    expect(ran.stderr).toContain("502 (QA_REGISTRATION_FAILED)");
  } finally {
    await blocked.close();
  }
});

test("account.qa-run.02 — the seed requires a run id before connecting", async () => {
  const ran = await run(["--url", "http://127.0.0.1:1"]);
  expect(ran.status).toBe(2);
  expect(ran.stderr).toContain("--run");
});

// the person's day changes at six, not at midnight (D65): a seed run between them wrote for a day the server said had not
// come. Both ends of those six hours, the change itself, noon and a new month; each run has its own id and people, so
// they go side by side.
test.concurrent.each([
  ["00:00", "2026-11-30T00:00:00+09:00"],
  ["05:59", "2026-11-30T05:59:00+09:00"],
  ["06:00", "2026-11-30T06:00:00+09:00"],
  ["12:00", "2026-11-30T12:00:00+09:00"],
  ["the first of the month 00:00", "2026-12-01T00:00:00+09:00"],
])(
  "the seed run at %s Korean time is taken whole",
  async (_, at) => {
    const id = `clock-${at.replace(/\D/g, "")}`;
    const ran = await seed("--run", id, "--only", "user-a", "--now", at);
    expect(ran.status, `${ran.stdout}\n${ran.stderr}`).toBe(0);
    expect((await items(await login(id, "user-a"), "/v1/routines")).length).toBe(5);
  },
  240_000,
);

test("the seed refuses production", async () => {
  const production = await run(["--run", "do-not-create", "--url", "https://nabom.chorok.day"]);
  expect(production.status).toBe(2);
  expect(production.stderr).toContain("refuses");
});
