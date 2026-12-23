/**
 * What a run of the tests ran, held to what it had to run: a runner that leaves files out (a setting of its workers or
 * its harness, a glob that no longer matches, a split that drops one) ends green with fewer tests.
 *
 *   bun tools/check-junit-files.ts --shards <dir> [--disk] [--merge <junit.xml>]
 *   bun tools/check-junit-files.ts <junit.xml> --browser
 *
 * `--shards`: `<dir>` holds one folder per job of CI's `tests`, with its `shard.json` (`tools/ci-shards.ts`) and its
 * `unit-junit.xml`. Every job was there and split the same list, no file ran twice, every file of the list ran and no
 * other. With `--disk` (a run of every test) every test file on disk ran too, but the `*-browser.test.ts` ones and
 * `tools/test/real-tree.test.ts` (CI runs what that one runs as steps of their own). `--merge` writes the jobs' reports
 * as one, which `evidence:refresh --from-run` reads.
 *
 * `--browser`: the report of `bun run test:e2e` has every `*-browser.test.ts` file on disk.
 */
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Plan } from "./ci-shards.ts";

const args = process.argv.slice(2);
/** Takes `name` out of the arguments, with the value after it when it has one. */
const take = (name: string, values: 0 | 1): string | undefined => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : (args.splice(at, values + 1)[values] ?? "");
};
const shards = take("--shards", 1);
const merge = take("--merge", 1);
const disk = take("--disk", 0) !== undefined;
const browser = take("--browser", 0) !== undefined;
if (shards === undefined ? !browser || args.length !== 1 : browser || args.length !== 0) {
  console.error(
    "usage: bun tools/check-junit-files.ts --shards <dir> [--disk] [--merge <junit.xml>] | <junit.xml> --browser",
  );
  process.exit(2);
}

const byName = (a: string, b: string): number => a.localeCompare(b);
const suitesOf = (report: string): ReadonlyArray<string> =>
  [...readFileSync(report, "utf8").matchAll(/<testsuite name="([^"]*)"/g)].map(
    (found) => found[1] ?? "",
  );
const onDisk = (): ReadonlyArray<string> =>
  globSync("{apps,packages,tools}/**/*.test.{ts,tsx}").filter(
    (file) =>
      !file.includes("node_modules/") &&
      !file.startsWith("tools/arch-check/test/fixtures/") &&
      file !== "tools/test/real-tree.test.ts" &&
      file.endsWith("-browser.test.ts") === browser,
  );

const problems: Array<string> = [];
const missing = (expected: ReadonlyArray<string>, ran: ReadonlySet<string>): void => {
  for (const file of expected.filter((each) => !ran.has(each)).sort(byName))
    problems.push(`did not run: ${file}`);
};

/** The reports as one: their suites under one root, the counts added up. */
const merged = (reports: ReadonlyArray<string>): string => {
  const total = { tests: 0, failures: 0, errors: 0, time: 0 };
  const suites = reports.map((report) => {
    const xml = readFileSync(report, "utf8");
    const root = /<testsuites\b[^>]*>/.exec(xml)?.[0] ?? "";
    for (const key of ["tests", "failures", "errors", "time"] as const)
      total[key] += Number(new RegExp(` ${key}="([^"]*)"`).exec(root)?.[1] ?? 0);
    const end = xml.lastIndexOf("</testsuites>");
    return end < 0 ? "" : xml.slice(xml.indexOf(root) + root.length, end);
  });
  const counts = `tests="${total.tests}" failures="${total.failures}" errors="${total.errors}" time="${total.time}"`;
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<testsuites name="vitest tests" ${counts}>${suites.join("")}</testsuites>\n`;
};

/** The list a job wrote (`tools/ci-shards.ts`). */
const planIn = (path: string): Plan => JSON.parse(readFileSync(path, "utf8"));

const checkShards = (folder: string): void => {
  const jobs = (existsSync(folder) ? readdirSync(folder).sort(byName) : []).map((name) => {
    const plan = join(folder, name, "shard.json");
    const report = join(folder, name, "unit-junit.xml");
    return {
      plan: existsSync(plan) ? planIn(plan) : undefined,
      report: existsSync(report) ? report : undefined,
    };
  });
  const plans = jobs.flatMap((job) => (job.plan === undefined ? [] : [job.plan]));
  const count = plans[0]?.count ?? 0;
  const indexes = plans.map((plan) => plan.index).sort((a, b) => a - b);
  if (count === 0 || indexes.join() !== Array.from({ length: count }, (_, at) => at + 1).join())
    problems.push(`the lists of jobs [${indexes.join()}] of ${count}`);
  const lists = plans.map((plan) => JSON.stringify([plan.text === true, plan.count, plan.all]));
  if (new Set(lists).size > 1) problems.push("the jobs did not split the same list");
  if (plans.length > 0 && plans.every((plan) => plan.text === true)) {
    if (disk) problems.push("a run of every test is never a run of text only");
    else console.log("check-junit-files: a change of text only, no test ran");
    return;
  }

  const ran = new Map<string, number>();
  for (const { plan, report } of jobs) {
    if (plan === undefined) continue;
    if (report === undefined) {
      if (plan.mine.length > 0) problems.push(`job ${plan.index} left no report`);
      continue;
    }
    const suites = suitesOf(report);
    for (const file of suites) ran.set(file, (ran.get(file) ?? 0) + 1);
    const seconds = [...readFileSync(report, "utf8").matchAll(/<testsuite [^>]*? time="([^"]*)"/g)]
      .map((found) => Number(found[1]))
      .reduce((sum, each) => sum + each, 0);
    console.log(`  job ${plan.index}: ${suites.length} files, ${Math.round(seconds)} s of tests`);
  }
  const all = plans[0]?.all ?? [];
  for (const [file, times] of ran) if (times > 1) problems.push(`ran ${times} times: ${file}`);
  const ofList = new Set(all);
  for (const file of ran.keys())
    if (!ofList.has(file)) problems.push(`ran but not on the list: ${file}`);
  const expected = disk ? [...new Set([...all, ...onDisk()])] : all;
  // a run of every test that lists no file is not a pass of this check either
  if (disk && expected.length === 0) problems.push("no test file on disk");
  missing(expected, new Set(ran.keys()));
  console.log(
    `check-junit-files: ${expected.length} test files to run, ${ran.size} ran in ${count} jobs`,
  );

  if (merge !== undefined) {
    mkdirSync(dirname(merge), { recursive: true });
    writeFileSync(merge, merged(jobs.flatMap((job) => (job.report ? [job.report] : []))));
  }
};

if (shards === undefined) {
  const [report = ""] = args;
  const ran = new Set(suitesOf(report));
  const files = onDisk();
  console.log(`check-junit-files: ${files.length} test files on disk, ${ran.size} in ${report}`);
  if (files.length === 0) problems.push("no test file on disk");
  missing(files, ran);
} else checkShards(shards);

if (problems.length > 0) {
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
