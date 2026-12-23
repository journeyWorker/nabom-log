/**
 * `bun tools/test-times.ts <junit.xml>…`: writes `tools/test-times.json`, the seconds each test file took, from the
 * reports of a full run of CI (its `unit-junit` artifact). CI splits its test jobs by this table (`tools/ci-shards.ts`).
 * A file the table has not is weighed as the median of its kind, so it is written again only when the jobs drift apart.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const reports = process.argv.slice(2);
if (reports.length === 0) {
  console.error("usage: bun tools/test-times.ts <junit.xml>…");
  process.exit(2);
}

const times = new Map<string, number>();
for (const report of reports)
  for (const [, file = "", seconds] of readFileSync(report, "utf8").matchAll(
    /<testsuite name="([^"]*)"[^>]*? time="([^"]*)"/g,
  ))
    if (existsSync(file)) times.set(file, Math.round(Number(seconds) * 10) / 10);

const table = Object.fromEntries([...times].sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync("tools/test-times.json", `${JSON.stringify(table, null, 2)}\n`);
console.log(`test-times: ${times.size} files`);
