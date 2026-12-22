/**
 * `bun run evidence:refresh`: re-record the evidence of every scenario from one real run of the whole test suite.
 *
 *   bun run evidence:refresh --actor <name> --session <ses_…> --role <role>
 *
 * The gate calls evidence stale once it is more than `max_commits_behind` commits behind HEAD (.canon/policy.yaml). This
 * runs the suite the way CI does, in two runs with the junit reporter: the tests without a Chrome on every worker, then
 * the `*-browser.test.ts` files one at a time (a Chrome with its windows takes a core of its own, and two beside each
 * other starve one another: one run of the whole suite on every worker had 25 failures on 2026-12-05, CI's split had none).
 * Only when both passed it binds the two reports to their scenarios with `canon evidence add-all` (one record per
 * scenario, each with its own cases). Run it when `canon gate check` reports stale evidence, as the last commit of a PR;
 * commit `.canon/` afterwards. Any other argument goes to `canon evidence add-all` as it is.
 * Exit 0 = the records are written; 1 = a test failed (nothing is recorded) or canon refused; 2 = wrong arguments.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const RUNS = [
  {
    report: "test-results/unit-junit.xml",
    command: ["bunx", "vp", "test", "run", "--exclude", "**/*-browser.test.ts"],
  },
  {
    report: "test-results/e2e-junit.xml",
    command: ["bunx", "vp", "test", "run", "browser.test.ts", "--maxWorkers=1"],
  },
].map(({ report, command }) => ({
  report,
  command: [...command, "--reporter=junit", `--outputFile=${report}`],
}));

const forwarded = process.argv.slice(2);
// canon 0.49 refuses `evidence add-all` without the attesting role, after the whole suite has run: ask before running it
const roleDeclared = process.env["CANON_ROLE"] !== undefined;
for (const required of ["--actor", "--session", ...(roleDeclared ? [] : ["--role"])]) {
  if (!forwarded.includes(required)) {
    console.error(
      `evidence:refresh: ${required} is missing (bun run evidence:refresh --actor <name> --session <ses_…> --role <role>)`,
    );
    process.exit(2);
  }
}

for (const { command } of RUNS) {
  console.log(`> ${command.join(" ")}`);
  const tested = spawnSync(command[0] ?? "bunx", command.slice(1), { cwd: ROOT, stdio: "inherit" });
  if (tested.status !== 0) {
    console.error("evidence:refresh: the tests did not all pass; no evidence was recorded");
    process.exit(1);
  }
}

const recorded = spawnSync(
  join(ROOT, "node_modules/.bin/canon"),
  [
    "evidence",
    "add-all",
    ...RUNS.flatMap(({ report }) => ["--report", `junit:${report}`]),
    "--ref",
    RUNS.map(({ command }) => command.join(" ")).join(" && "),
    "--summary",
    "passed in the full suite",
    ...forwarded,
  ],
  { cwd: ROOT, stdio: "inherit" },
);
process.exit(recorded.status === 0 ? 0 : 1);
