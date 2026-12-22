/**
 * The test sign-in is on the dev Worker only, and this proves it where it matters: in what is built. The production web
 * build and the production Worker over it (`cf build --mode prod`: what `deploy:prod` uploads, files and all) are searched
 * for what only the test sign-in has; the dev builds are searched too, so that a search that finds nothing is not
 * a search that cannot find. The import rule `qa-only-at-qa-entry` (`bun run check:arch`) is the structure; this is the result.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { bin, ROOT } from "../lib/run.ts";
import { workerTree } from "../test-support/worker-tree.ts";

const tree = workerTree();
afterAll(() => tree.remove());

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

const buildWeb = (outDir: string, env: NodeJS.ProcessEnv) => {
  const ran = spawnSync(bin("vp"), ["build", "--outDir", outDir, "--emptyOutDir"], {
    cwd: join(ROOT, "apps/web"),
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (ran.status !== 0) throw new Error(`the web build:\n${ran.stdout}${ran.stderr}`);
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

const holds: Record<"webProd" | "webDev" | "workerProd" | "workerDev", ReadonlyArray<string>> = {
  webProd: MARKERS,
  webDev: [],
  workerProd: MARKERS,
  workerDev: [],
};

beforeAll(() => {
  // a deploy builds with no NODE_ENV of its own, which is production. Vitest hands its children NODE_ENV=test, under which
  // a build keeps the development-only code (the mock server among it): not what is shipped
  const { VITE_QA_LOGIN: _qa, ...inherited } = process.env;
  const env = { ...inherited, NODE_ENV: "production" };
  buildWeb(tree.web.prod, env);
  buildWeb(tree.web.dev, { ...env, VITE_QA_LOGIN: "1" });
  holds.webProd = found(tree.web.prod);
  holds.webDev = found(tree.web.dev);
  // one after the other: a build replaces the one before it
  holds.workerProd = found(tree.build("prod"));
  holds.workerDev = found(join(tree.build("dev"), "workers"));
}, 240_000);

test("account.qa-run.07 — the production builds hold no test sign-in markers", () => {
  expect(holds.webProd).toEqual([]);
  expect(holds.workerProd).toEqual([]);
});

test("the dev builds do hold it, so the search above can find it", () => {
  expect(holds.webDev).toEqual(expect.arrayContaining(WEB_MARKERS));
  expect(holds.workerDev).toEqual(expect.arrayContaining(API_MARKERS));
});
