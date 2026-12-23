/**
 * `bun tools/test-times.ts <junit.xml>…`: writes into `tools/test-times.json` the seconds each test file took, from the
 * reports of runs of CI (the `unit-junit` and `e2e-junit` artifacts, or a job's). CI splits its test jobs by this table
 * (`tools/ci-shards.ts`). A file no report names keeps its seconds, and a file that is gone leaves the table. A file the
 * table has not is weighed as the median of its kind, so it is written again only when the jobs drift apart.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const reports = process.argv.slice(2);
if (reports.length === 0) {
  console.error("usage: bun tools/test-times.ts <junit.xml>…");
  process.exit(2);
}

const before: Readonly<Record<string, number>> = JSON.parse(
  readFileSync("tools/test-times.json", "utf8"),
);
const times = new Map(Object.entries(before));
for (const report of reports)
  for (const [, file = "", seconds] of readFileSync(report, "utf8").matchAll(
    /<testsuite name="([^"]*)"[^>]*? time="([^"]*)"/g,
  ))
    times.set(file, Math.round(Number(seconds) * 10) / 10);

const kept = [...times].filter(([file]) => existsSync(file)).sort(([a], [b]) => (a < b ? -1 : 1));
writeFileSync("tools/test-times.json", `${JSON.stringify(Object.fromEntries(kept), null, 2)}\n`);
console.log(`test-times: ${kept.length} files`);
