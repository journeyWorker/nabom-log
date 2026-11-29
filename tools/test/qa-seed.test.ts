import { execFile } from "node:child_process";
import { join } from "node:path";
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

const login = async (persona: string): Promise<string> => {
  const response = await fetch(`${api.url}/api/qa/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ persona }),
  });
  return response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");
};

const items = async (cookie: string, path: string, where: unknown = {}) => {
  const response = await fetch(`${api.url}${path}`, {
    method: "QUERY",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ where }),
  });
  return (await response.json<{ data: { items: Array<Record<string, any>> } }>()).data.items;
};

test("the seed gives 또뚱이 three weeks she lives in, 승상 ten days and the empty account nothing, and a second run starts over", async () => {
  const ran = await seed();
  expect(ran.status, `${ran.stdout}\n${ran.stderr}`).toBe(0);

  const tt = await login("ttottungi");
  const routines = await items(tt, "/v1/routines");
  expect(routines.map((routine) => routine.name).toSorted((a, b) => a.localeCompare(b))).toEqual(
    ["물 마시기", "시 한 편 쓰기", "아침 스트레칭", "책 읽기", "필사"].toSorted((a, b) =>
      a.localeCompare(b),
    ),
  );
  const stickers = await items(tt, "/v1/stickers");
  expect(stickers.length).toBeGreaterThan(40);
  // a postponement chain of three hops, a monthly club, a someday list
  const plans = await items(tt, "/v1/plan-items", { on: { $gte: "2000-01-01" } });
  expect(plans.filter((plan) => plan.movedTo !== undefined).length).toBeGreaterThanOrEqual(3);
  expect(
    plans.some((plan) => plan.title === "시 합평 원고 마무리" && plan.outcome === "open"),
  ).toBe(true);
  const series = await items(tt, "/v1/plan-series");
  expect(series.map((each) => each.title).toSorted((a, b) => a.localeCompare(b))).toEqual([
    "독서 모임",
    "월급 통장 나누기",
  ]);
  const someday = await items(tt, "/v1/plan-items", { placement: "someday" });
  expect(someday.map((plan) => plan.title)).toContain("피아노 배우기");
  const days = await items(tt, "/v1/days");
  expect(days.length).toBeGreaterThanOrEqual(12);
  expect(days.some((day) => day.diaryLength !== undefined && day.diaryLength > 0)).toBe(true);
  expect((await items(tt, "/v1/emotions")).some((emotion) => emotion.name === "몽글몽글")).toBe(
    true,
  );

  const who = await (
    await fetch(`${api.url}/v1/whoami`, { headers: { cookie: await login("journey") } })
  ).json<{
    data: { operator: boolean };
  }>();
  expect(who.data.operator).toBe(true);
  expect(await items(await login("empty"), "/v1/routines")).toEqual([]);

  // the history is dated by the days it was lived, not by the day it was seeded
  const oldest = await api.db
    .prepare("SELECT min(recorded_at) AS at FROM journal WHERE module = 'routine'")
    .first<{ at: number }>();
  expect(Date.now() - (oldest?.at ?? Date.now())).toBeGreaterThan(19 * 24 * 60 * 60 * 1000);

  const again = await seed("--only", "ttottungi");
  expect(again.status, `${again.stdout}\n${again.stderr}`).toBe(0);
  expect((await items(await login("ttottungi"), "/v1/routines")).length).toBe(5);
}, 240_000);

// the person's day changes at six, not at midnight (D65): a seed run between them wrote for a day the server said had not come
test.each([
  ["00:00", "2026-11-30T00:00:00+09:00"],
  ["00:30", "2026-11-30T00:30:00+09:00"],
  ["05:59", "2026-11-30T05:59:00+09:00"],
  ["06:00", "2026-11-30T06:00:00+09:00"],
  ["06:00:30", "2026-11-30T06:00:30+09:00"],
  ["12:00", "2026-11-30T12:00:00+09:00"],
  ["the first of the month 00:00", "2026-12-01T00:00:00+09:00"],
])(
  "the seed run at %s Korean time is taken whole",
  async (_, at) => {
    const ran = await seed("--now", at);
    expect(ran.status, `${ran.stdout}\n${ran.stderr}`).toBe(0);
    expect((await items(await login("ttottungi"), "/v1/routines")).length).toBe(5);
  },
  240_000,
);

test("the seed refuses production", async () => {
  const production = await run(["--url", "https://nabom.chorok.day"]);
  expect(production.status).toBe(2);
  expect(production.stderr).toContain("refuses");
});
