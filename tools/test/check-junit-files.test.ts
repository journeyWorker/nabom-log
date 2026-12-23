/**
 * `tools/check-junit-files.ts` on a tree of its own: the reports of CI's test jobs, the browser ones too, against the
 * list they split and, for a run of every test, against the test files on disk.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";

const tool = join(import.meta.dirname, "../check-junit-files.ts");
const root = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "junit-files-test-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const DOM = "apps/web/test/day-dom.test.tsx";
const DOMAIN = "packages/domain/test/day.test.ts";
const BROWSER = "apps/web/test/day-browser.test.ts";
for (const file of [DOM, DOMAIN, BROWSER, "tools/test/real-tree.test.ts"]) {
  mkdirSync(join(root, dirname(file)), { recursive: true });
  writeFileSync(join(root, file), "");
}

const junit = (suites: ReadonlyArray<string>): string =>
  `<?xml version="1.0"?>\n<testsuites name="vitest tests" tests="${suites.length}" failures="0" errors="0" time="1">${suites
    .map(
      (name) =>
        `<testsuite name="${name}" tests="1" time="1"><testcase name="t"></testcase></testsuite>`,
    )
    .join("")}</testsuites>\n`;

const run = (...args: ReadonlyArray<string>) => {
  const done = spawnSync("bun", [tool, ...args], { cwd: root, encoding: "utf8" });
  return { status: done.status, said: `${done.stdout}${done.stderr}` };
};

interface Job {
  readonly ran: ReadonlyArray<string>;
  readonly all?: ReadonlyArray<string>;
  readonly text?: boolean;
}
let case_ = 0;
/** The reports of a run of `count` jobs, of which `jobs` left one, checked with `flags`. */
const jobs = (count: number, given: ReadonlyArray<Job>, ...flags: ReadonlyArray<string>) => {
  const report = flags.includes("--browser") ? "e2e-junit.xml" : "unit-junit.xml";
  const folder = `shards-${(case_ += 1)}`;
  for (const [at, { ran, all = [DOM, DOMAIN], text }] of given.entries()) {
    const job = join(root, folder, `shard-${at + 1}`);
    mkdirSync(job, { recursive: true });
    writeFileSync(
      join(job, "shard.json"),
      JSON.stringify({ index: at + 1, count, all, mine: ran, text }),
    );
    if (ran.length > 0) writeFileSync(join(job, report), junit(ran));
  }
  return run("--shards", folder, ...flags);
};

test("passes when the jobs together ran every file of the list, and writes their reports as one", () => {
  const ran = jobs(2, [{ ran: [DOM] }, { ran: [DOMAIN] }], "--disk", "--merge", "one.xml");
  expect(ran.status).toBe(0);
  const one = readFileSync(join(root, "one.xml"), "utf8");
  expect(one).toContain('tests="2" failures="0" errors="0" time="2"');
  expect(one.match(/<testsuite name=/g)).toHaveLength(2);
});

test("fails and names a file of the list that no job ran", () => {
  const ran = jobs(2, [{ ran: [DOM] }, { ran: [] }]);
  expect(ran.status).toBe(1);
  expect(ran.said).toContain(`did not run: ${DOMAIN}`);
});

test("--disk fails on a file on disk that the list left out", () => {
  const given = [{ ran: [DOM], all: [DOM] }];
  expect(jobs(1, given).status).toBe(0);
  expect(jobs(1, given, "--disk").said).toContain(`did not run: ${DOMAIN}`);
});

test("fails on a file that ran in two jobs, on a job that is not there and on jobs that split other lists", () => {
  expect(jobs(2, [{ ran: [DOM, DOMAIN] }, { ran: [DOMAIN] }]).said).toContain(
    `ran 2 times: ${DOMAIN}`,
  );
  expect(jobs(2, [{ ran: [DOM, DOMAIN] }]).said).toContain("the lists of jobs [1] of 2");
  const other = jobs(2, [{ ran: [DOM] }, { ran: [DOMAIN], all: [DOMAIN] }]);
  expect(other.status).toBe(1);
  expect(other.said).toContain("the jobs did not split the same list");
});

test("a change of text only runs no test and passes, unless every test had to run", () => {
  const given = [{ ran: [], all: [], text: true }];
  expect(jobs(1, given).status).toBe(0);
  expect(jobs(1, given, "--disk").status).toBe(1);
});

test("--browser holds the reports of the browser jobs to the browser files on disk, and writes them as one", () => {
  const given = [{ ran: [BROWSER], all: [BROWSER] }];
  const ran = jobs(1, given, "--browser", "--disk", "--merge", "e2e.xml");
  expect(ran.status).toBe(0);
  expect(readFileSync(join(root, "e2e.xml"), "utf8")).toContain(`<testsuite name="${BROWSER}"`);
  expect(jobs(1, [{ ran: [DOM], all: [DOM] }], "--browser", "--disk").said).toContain(
    `did not run: ${BROWSER}`,
  );
});
