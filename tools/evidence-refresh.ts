/**
 * `bun run evidence:refresh`: re-record the evidence of every scenario from one real run of the whole test suite.
 *
 *   bun run evidence:refresh --actor <name> --session <ses_…> --role <role>
 *   bun run evidence:refresh --from-run <run id> --actor <name> --session <ses_…> --role <role>
 *
 * The gate calls evidence stale once it is more than `max_commits_behind` commits behind HEAD (.canon/policy.yaml). This
 * runs the suite the way CI does, in two runs with the junit reporter: the tests without a Chrome on every worker, then
 * the `*-browser.test.ts` files one at a time (a Chrome with its windows takes a core of its own, and two beside each
 * other starve one another: one run of the whole suite on every worker had 25 failures on 2026-12-05, CI's split had none).
 * Only when both passed it binds the two reports to their scenarios with `canon evidence add-all` (one record per
 * scenario, each with its own cases). Run it when `canon gate check` reports stale evidence, as the last commit of a PR;
 * commit `.canon/` afterwards. Any other argument goes to `canon evidence add-all` as it is.
 *
 * With `--from-run` no test runs here: the two reports are the artifacts `unit-junit` and `e2e-junit` of that run of
 * `.github/workflows/ci.yml`, and the records name the run's address. They are written for the run's head commit, so it
 * takes a successful run that tested exactly that commit (not a pull_request run, which tests a merge with the base), with
 * HEAD on that commit, on public main, and no uncommitted change to a tracked file. Only `--actor`, `--session`, `--role`
 * and `--as` go to canon then. CI leaves out tools/test/real-tree.test.ts, so app.checks.01 and app.seeded.01 get no
 * record from a run (docs/agents/architecture-backend.md).
 *
 * Exit 0 = the records are written; 1 = a test failed or the run is refused (nothing is recorded) or canon refused;
 * 2 = wrong arguments.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";

const ROOT = join(import.meta.dirname, "..");
const REPOSITORY = "journeyWorker/nabom-log";
const RUNS = [
  {
    name: "unit-junit",
    command: ["bunx", "vp", "test", "run", "--exclude", "**/*-browser.test.ts"],
  },
  {
    name: "e2e-junit",
    command: ["bunx", "vp", "test", "run", "browser.test.ts", "--maxWorkers=1"],
  },
].map(({ name, command }) => {
  const report = `test-results/${name}.xml`;
  return { name, report, command: [...command, "--reporter=junit", `--outputFile=${report}`] };
});
/** What `gh run view --json` answers of a run. */
const Run = Schema.fromJsonString(
  Schema.Struct({
    status: Schema.String,
    conclusion: Schema.String,
    event: Schema.String,
    headSha: Schema.String,
    url: Schema.String,
  }),
);

const usage = (why: string): never => {
  console.error(
    `evidence:refresh: ${why} (bun run evidence:refresh [--from-run <run id>] --actor <name> --session <ses_…> --role <role>)`,
  );
  process.exit(2);
};
const refuse = (why: string): never => {
  console.error(`evidence:refresh: ${why}; no evidence was recorded`);
  process.exit(1);
};
/** What a command printed; a command that fails refuses with what it said. */
const output = (command: string, args: ReadonlyArray<string>, failure: string): string => {
  const ran = spawnSync(command, [...args], { cwd: ROOT, encoding: "utf8" });
  if (ran.status !== 0) refuse(`${failure}: ${(ran.stderr ?? String(ran.error)).trim()}`);
  return ran.stdout.trim();
};

const testHere = () => {
  for (const { command } of RUNS) {
    console.log(`> ${command.join(" ")}`);
    const tested = spawnSync(command[0] ?? "bunx", command.slice(1), {
      cwd: ROOT,
      stdio: "inherit",
    });
    if (tested.status !== 0) refuse("the tests did not all pass");
  }
  return {
    ref: RUNS.map(({ command }) => command.join(" ")).join(" && "),
    summary: "passed in the full suite",
    commit: [],
  };
};

/** Takes the two reports of a CI run, once the run is shown to have tested this very commit and passed. */
const takeFromRun = (runId: string) => {
  if (output("git", ["status", "--porcelain", "--untracked-files=no"], "git status failed") !== "")
    refuse("a tracked file has uncommitted changes");
  const head = output("git", ["rev-parse", "HEAD"], "git rev-parse failed");
  output("git", ["fetch", "--quiet", "public", "main"], "public main was not fetched");
  if (
    spawnSync("git", ["merge-base", "--is-ancestor", head, "public/main"], { cwd: ROOT }).status !==
    0
  )
    refuse(`HEAD ${head} is not on public main`);

  const run = Schema.decodeUnknownSync(Run)(
    output(
      "gh",
      ["run", "view", runId, "-R", REPOSITORY, "--json", "status,conclusion,event,headSha,url"],
      `run ${runId} was not read`,
    ),
  );
  if (run.conclusion !== "success")
    refuse(`run ${runId} did not end in success (${run.status} ${run.conclusion})`);
  if (run.event === "pull_request")
    refuse(
      `run ${runId} is a pull_request run: it tested a merge with the base, not ${run.headSha}`,
    );
  if (run.headSha !== head) refuse(`run ${runId} tested ${run.headSha}, HEAD is ${head}`);

  for (const { name, report } of RUNS) {
    const path = join(ROOT, report);
    // gh does not write over a file, and an earlier run's report must not stand in for this one's
    rmSync(path, { force: true });
    output(
      "gh",
      ["run", "download", runId, "-R", REPOSITORY, "-n", name, "-D", "test-results"],
      `run ${runId} has no ${name} artifact to take`,
    );
    if (!existsSync(path)) refuse(`the ${name} artifact of run ${runId} has no ${name}.xml`);
    if (/<(?:failure|error)[\s/>]/.test(readFileSync(path, "utf8")))
      refuse(`the ${name} artifact of run ${runId} has failed tests`);
  }
  // canon records HEAD unless told: the commit is named, so one made here meanwhile cannot take the run's place
  return { ref: run.url, summary: "passed in the full CI run", commit: ["--rev", run.headSha] };
};

const forwarded = process.argv.slice(2);
const fromRunAt = forwarded.indexOf("--from-run");
let fromRun: string | undefined;
if (fromRunAt >= 0) {
  fromRun = forwarded.splice(fromRunAt, 2)[1];
  if (fromRun === undefined || !/^\d+$/.test(fromRun)) usage("--from-run takes a run id");
  // canon's `--rev`, `--repo`, `--input` or `--ref` would record something other than the run
  const own = ["--actor", "--session", "--role", "--as"];
  const other = forwarded.find((argument, at) => at % 2 === 0 && !own.includes(argument));
  if (other !== undefined) usage(`${other} does not go with --from-run`);
}
// canon 0.49 refuses `evidence add-all` without the attesting role, after the whole suite has run: ask before running it
const roleDeclared = process.env["CANON_ROLE"] !== undefined;
for (const required of ["--actor", "--session", ...(roleDeclared ? [] : ["--role"])]) {
  if (!forwarded.includes(required)) usage(`${required} is missing`);
}

const { ref, summary, commit } = fromRun === undefined ? testHere() : takeFromRun(fromRun);

const recorded = spawnSync(
  join(ROOT, "node_modules/.bin/canon"),
  [
    "evidence",
    "add-all",
    ...RUNS.flatMap(({ report }) => ["--report", `junit:${report}`]),
    "--ref",
    ref,
    "--summary",
    summary,
    ...commit,
    ...forwarded,
  ],
  { cwd: ROOT, stdio: "inherit" },
);
process.exit(recorded.status === 0 ? 0 : 1);
