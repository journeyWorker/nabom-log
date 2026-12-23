/**
 * `bun tools/check-junit-files.ts <junit.xml> [--browser]`: every test file on disk has its suite in the report of a run
 * of every test. A runner that leaves files out (a setting of its workers or its harness, a glob that no longer matches)
 * ends green with fewer tests, so CI runs this after such a run. Without `--browser` it is the report of `bun run test`:
 * every file but the `*-browser.test.ts` ones and `tools/test/real-tree.test.ts` (CI runs what that one runs as steps of
 * their own). With it, the report of `bun run test:e2e`: the `*-browser.test.ts` files.
 */
import { globSync, readFileSync } from "node:fs";

const [report, flag] = process.argv.slice(2);
if (report === undefined || (flag !== undefined && flag !== "--browser")) {
  console.error("usage: bun tools/check-junit-files.ts <junit.xml> [--browser]");
  process.exit(2);
}
const browser = flag === "--browser";

const ran = new Set(
  [...readFileSync(report, "utf8").matchAll(/<testsuite name="([^"]*)"/g)].map((found) => found[1]),
);
const onDisk = globSync("{apps,packages,tools}/**/*.test.{ts,tsx}").filter(
  (file) =>
    !file.includes("node_modules/") &&
    !file.startsWith("tools/arch-check/test/fixtures/") &&
    file !== "tools/test/real-tree.test.ts" &&
    file.endsWith("-browser.test.ts") === browser,
);
const missing = onDisk.filter((file) => !ran.has(file)).sort((a, b) => a.localeCompare(b));

console.log(`check-junit-files: ${onDisk.length} test files on disk, ${ran.size} in ${report}`);
// a run of no file at all is not a pass of this check either
if (onDisk.length === 0 || missing.length > 0) {
  for (const file of missing) console.error(`  did not run: ${file}`);
  process.exit(1);
}
