/**
 * The test sign-in is on the dev Worker only, and this proves it where it matters: in what is built. The production
 * Worker (`src/main.ts`, `--env production`) and the production web build are bundled as `deploy:prod` bundles them and
 * searched for what only the test sign-in has; the dev builds are searched too, so that a search that finds nothing is not
 * a search that cannot find. The import rule `qa-only-at-qa-entry` (`bun run check:arch`) is the structure; this is the result.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const ROOT = join(import.meta.dirname, "../..");
const BIN = join(ROOT, "node_modules/.bin");
const work = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "qa-absent-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

/** What only the test sign-in has: its route, its accounts, its request clock, its screen. */
const API_MARKERS = [
  "/api/qa/login",
  "/api/qa/runs",
  "qa.nabom.test",
  "qa-journey+",
  "qa_runs",
  "qa_run_personas",
  "x-qa-now",
];
const WEB_MARKERS = [
  "/api/qa/login",
  "테스트 계정으로 들어가기",
  "run id를 입력해 주세요.",
  "영문, 숫자, -로 1~32자를 적어 주세요.",
  "시드한 계정이 없어요. run id를 확인해 주세요.",
  "시드가 끝나지 않았어요. 완료 후 다시 눌러 주세요.",
  "고르지 않은 계정이에요. 다른 계정을 골라 주세요.",
  "시드를 마치지 못했어요. 새 run id로 시작해 주세요.",
];
const MARKERS = [...API_MARKERS, ...WEB_MARKERS];

const run = (cwd: string, command: string, args: ReadonlyArray<string>, env: NodeJS.ProcessEnv) => {
  const ran = spawnSync(command, [...args], {
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (ran.status !== 0)
    throw new Error(`${command} ${args.join(" ")}:\n${ran.stdout}${ran.stderr}`);
};

const filesUnder = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

/** Which markers the files under `dir` hold. */
const found = (dir: string): ReadonlyArray<string> => {
  const text = filesUnder(dir)
    .filter((file) => /\.(js|mjs|css|html|json)$/.test(file) && !file.endsWith(".map"))
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  return MARKERS.filter((marker) => text.includes(marker));
};

const without = (key: string): NodeJS.ProcessEnv => {
  const { [key]: _dropped, ...rest } = process.env;
  return rest;
};

const dirs = { webProd: "", webDev: "", apiProd: "", apiDev: "" };

beforeAll(() => {
  const web = join(ROOT, "apps/web");
  const api = join(ROOT, "apps/api");
  for (const name of Object.keys(dirs)) mkdirSync(join(work, name));
  dirs.webProd = join(work, "webProd");
  dirs.webDev = join(work, "webDev");
  dirs.apiProd = join(work, "apiProd");
  dirs.apiDev = join(work, "apiDev");
  run(
    web,
    join(BIN, "vp"),
    ["build", "--outDir", dirs.webProd, "--emptyOutDir"],
    without("VITE_QA_LOGIN"),
  );
  run(web, join(BIN, "vp"), ["build", "--outDir", dirs.webDev, "--emptyOutDir"], {
    ...process.env,
    VITE_QA_LOGIN: "1",
  });
  // the production Worker as `deploy:prod` bundles it; the dev Worker as `deploy:dev` does
  run(
    api,
    join(BIN, "wrangler"),
    [
      "deploy",
      "--config",
      "wrangler.jsonc",
      "--env",
      "production",
      "--dry-run",
      "--outdir",
      dirs.apiProd,
      "--assets",
      dirs.webProd,
    ],
    process.env,
  );
  run(
    api,
    join(BIN, "wrangler"),
    [
      "deploy",
      "src/main-qa.ts",
      "--config",
      "wrangler.jsonc",
      "--dry-run",
      "--outdir",
      dirs.apiDev,
      "--assets",
      dirs.webDev,
    ],
    process.env,
  );
}, 240_000);

test("account.qa-run.07 — the production builds hold no test sign-in markers", () => {
  expect(found(dirs.webProd)).toEqual([]);
  expect(found(dirs.apiProd)).toEqual([]);
});

test("the dev builds do hold it, so the search above can find it", () => {
  expect(found(dirs.webDev)).toEqual(expect.arrayContaining(WEB_MARKERS));
  expect(found(dirs.apiDev)).toEqual(expect.arrayContaining(API_MARKERS));
});
