/** `tools/check-junit-files.ts` on a tree of its own: a test file on disk that the report has no suite of fails it. */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";

const tool = join(import.meta.dirname, "../check-junit-files.ts");
const root = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "junit-files-test-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

for (const file of [
  "apps/web/test/day-dom.test.tsx",
  "apps/web/test/day-browser.test.ts",
  "packages/domain/test/day.test.ts",
  "tools/test/real-tree.test.ts",
]) {
  mkdirSync(join(root, dirname(file)), { recursive: true });
  writeFileSync(join(root, file), "");
}

const check = (suites: ReadonlyArray<string>, ...flags: ReadonlyArray<string>) => {
  writeFileSync(
    join(root, "junit.xml"),
    `<testsuites>${suites.map((name) => `<testsuite name="${name}" tests="1">`).join("")}</testsuites>`,
  );
  const done = spawnSync("bun", [tool, "junit.xml", ...flags], { cwd: root, encoding: "utf8" });
  return { status: done.status, said: `${done.stdout}${done.stderr}` };
};

test("passes when every file of the run has its suite: the browser files and the real tree are not its", () => {
  const ran = check(["apps/web/test/day-dom.test.tsx", "packages/domain/test/day.test.ts"]);
  expect(ran.status).toBe(0);
});

test("fails and names a file on disk that did not run", () => {
  const ran = check(["apps/web/test/day-dom.test.tsx"]);
  expect(ran.status).toBe(1);
  expect(ran.said).toContain("did not run: packages/domain/test/day.test.ts");
});

test("--browser holds the report of the browser run to the browser files", () => {
  expect(check(["apps/web/test/day-browser.test.ts"], "--browser").status).toBe(0);
  expect(check(["apps/web/test/day-dom.test.tsx"], "--browser").said).toContain(
    "did not run: apps/web/test/day-browser.test.ts",
  );
});
