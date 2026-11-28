/**
 * `bun run evidence:refresh`: re-record the evidence of every scenario from one real run of the whole test suite.
 *
 *   bun run evidence:refresh --actor <name> --session <ses_…> [--role <role>]
 *
 * The gate calls evidence stale once it is more than `max_commits_behind` commits behind HEAD (.canon/policy.yaml). This
 * runs `vp test run` with the junit reporter, and only when every test
 * passed binds the report to its scenarios with `canon evidence add --all-scenarios` (one record per scenario, each with
 * its own cases). Run it when `canon gate check` reports stale evidence, as the last commit of a PR; commit `.canon/`
 * afterwards. Any other argument goes to `canon evidence add` as it is.
 * Exit 0 = the records are written; 1 = a test failed (nothing is recorded) or canon refused; 2 = wrong arguments.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const REPORT = "test-results/all-junit.xml";
const TEST = ["bunx", "vp", "test", "run", "--reporter=junit", `--outputFile=${REPORT}`];

const forwarded = process.argv.slice(2);
for (const required of ["--actor", "--session"]) {
  if (!forwarded.includes(required)) {
    console.error(
      `evidence:refresh: ${required} is missing (bun run evidence:refresh --actor <name> --session <ses_…>)`,
    );
    process.exit(2);
  }
}

console.log(`> ${TEST.join(" ")}`);
const tested = spawnSync(TEST[0] ?? "bunx", TEST.slice(1), { cwd: ROOT, stdio: "inherit" });
if (tested.status !== 0) {
  console.error("evidence:refresh: the tests did not all pass; no evidence was recorded");
  process.exit(1);
}

const recorded = spawnSync(
  "canon",
  [
    "evidence",
    "add",
    "--all-scenarios",
    "--report",
    `junit:${REPORT}`,
    "--ref",
    TEST.join(" "),
    "--summary",
    "passed in the full suite",
    ...forwarded,
  ],
  { cwd: ROOT, stdio: "inherit" },
);
process.exit(recorded.status === 0 ? 0 : 1);
