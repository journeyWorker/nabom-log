/**
 * `tools/pr/land.sh` and `tools/pr/ff.sh` against a stub of `gh` (and of `git` and `sleep`: nothing leaves the machine).
 * The stub keeps PRs as GitHub does: a branch name names every PR that ever had it, open, closed or merged, and
 * `gh pr view` or `gh pr checks` given a branch falls back to a closed or merged one when none is open. That is how
 * bd46e543 reached main with no CI: `ff.sh` read the checks of PR #43, merged long before at d87f88db, by the name
 * `land/<branch>` they shared.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";

const tools = join(import.meta.dirname, "../pr");
const base = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "pr-land-test-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const LANDED = "bd46e543bd46e543bd46e543bd46e543bd46e543";
const OLD = "d87f88dbd87f88dbd87f88dbd87f88dbd87f88db";

interface Pr {
  readonly number: number;
  readonly head: string;
  readonly state: "OPEN" | "CLOSED" | "MERGED";
  readonly oid: string;
  /** A PR from a fork of the repository: `--head` names its branch too, as GitHub has no owner in it there. */
  readonly fork?: boolean;
  /** The branch it is to be merged into, `main` when not said. */
  readonly base?: string;
}
/** A run of the workflow, as far as `gh run list` is asked about it. */
interface Run {
  readonly headSha: string;
  readonly event: string;
  readonly conclusion: string;
  readonly url: string;
}
interface World {
  readonly prs: Array<Pr>;
  /** The check names and buckets of a commit. */
  readonly checks: Record<string, ReadonlyArray<readonly [string, string]>>;
  readonly checkDelay?: number;
  /** The workflow's runs; `gh run list` fails when the world names none. */
  readonly runs?: ReadonlyArray<Run>;
  /** GitHub has not yet noticed that main holds the PR's commit. */
  readonly mergeUnseen?: boolean;
  /** GitHub refuses to start the workflow by hand. */
  readonly dispatchFails?: boolean;
}

/**
 * `gh` as far as the two scripts ask it, over the world in `world.json`; each call is written to `calls.log`. A list is
 * the fields asked (`--json`) of every PR of that head, forks' included, and `--jq` runs on it with jq as gh's does.
 */
const GH = `#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const dir = ${JSON.stringify("__DIR__")};
const args = process.argv.slice(2);
appendFileSync(dir + "/calls.log", "gh " + args.join(" ") + "\\n");
const world = JSON.parse(readFileSync(dir + "/world.json", "utf8"));
const flag = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
/* the one argument that is not an option or an option's value (every option asked here takes one) */
let positional;
for (let at = 2; at < args.length; at += 1)
  if (args[at].startsWith("-")) at += 1;
  else positional ??= args[at];
/* a branch names its open PR, else the latest of the closed and merged ones */
const byBranch = (head) => {
  const all = world.prs.filter((pr) => pr.head === head);
  return all.find((pr) => pr.state === "OPEN") ?? all.sort((a, b) => b.number - a.number)[0];
};
const pick = (arg) => (/^[0-9]+$/.test(arg) ? world.prs.find((pr) => pr.number === Number(arg)) : byBranch(arg));
const [group, verb] = args;
if (group === "workflow") process.exit(world.dispatchFails ? 1 : 0);
if (group === "run") {
  if (world.runs === undefined) { console.error("HTTP 502"); process.exit(1); }
  const asked = world.runs.filter(
    (run) => run.headSha === flag("--commit") && run.event === flag("--event") && run.conclusion === flag("--status"),
  );
  const rows = asked.slice(0, Number(flag("--limit")));
  process.stdout.write(spawnSync("jq", ["-r", flag("--jq")], { input: JSON.stringify(rows), encoding: "utf8" }).stdout);
  process.exit(0);
}
if (group !== "pr") process.exit(2);
if (verb === "view") {
  const pr = pick(positional);
  if (pr === undefined) process.exit(1);
  process.stdout.write(spawnSync("jq", ["-r", flag("--jq")], { input: JSON.stringify({ state: pr.state }), encoding: "utf8" }).stdout);
  process.exit(0);
}
if (verb === "list") {
  const state = (flag("--state") ?? "open").toUpperCase();
  const fields = { number: (pr) => pr.number, headRefOid: (pr) => pr.oid, isCrossRepository: (pr) => pr.fork === true };
  const listed = world.prs
    .filter((pr) => pr.head === (flag("--head") ?? pr.head) && (pr.base ?? "main") === (flag("--base") ?? pr.base ?? "main"))
    .filter((pr) => state === "ALL" || pr.state === state)
    .map((pr) => Object.fromEntries(flag("--json").split(",").map((field) => [field, fields[field](pr)])));
  const jq = flag("--jq");
  if (jq === undefined) console.log(JSON.stringify(listed));
  else process.stdout.write(spawnSync("jq", ["-r", jq], { input: JSON.stringify(listed), encoding: "utf8" }).stdout);
  process.exit(0);
}
if (verb === "create") {
  if (flag("--repo") === undefined) { console.error("USAGE: use forca pr create"); process.exit(2); }
  const number = Math.max(0, ...world.prs.map((pr) => pr.number)) + 1;
  world.prs.push({ number, head: flag("--head"), state: "OPEN", oid: world.pushed[flag("--head")] });
  writeFileSync(dir + "/world.json", JSON.stringify(world));
  console.log("https://github.com/journeyWorker/nabom-log/pull/" + number);
  process.exit(0);
}
if (verb === "checks") {
  const pr = pick(positional);
  if (pr === undefined) { console.log("no pull requests found"); process.exit(1); }
  const checks = world.checks[pr.oid] ?? [];
  if (world.checkDelay > 0) {
    world.checkDelay -= 1;
    writeFileSync(dir + "/world.json", JSON.stringify(world));
    console.error("no checks reported on the branch");
    process.exit(1);
  }
  if (checks.length === 0) { console.error("no checks reported on the branch"); process.exit(1); }
  const rows = checks.map(([name, bucket]) => ({ name, bucket }));
  process.stdout.write(spawnSync("jq", ["-r", flag("--jq")], { input: JSON.stringify(rows), encoding: "utf8" }).stdout);
  process.exit(0);
}
process.exit(2);
`;

/** \`git\` with no repository behind it: the commit is \`__SHA__\`, nothing is merged or private, and a push is written down (to the world too, as GitHub would have it). */
const GIT = `#!/usr/bin/env bun
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const dir = ${JSON.stringify("__DIR__")};
const args = process.argv.slice(2);
appendFileSync(dir + "/calls.log", "git " + args.join(" ") + "\\n");
let at = 0;
while (args[at] === "-c" || args[at] === "-C") at += 2;
const verb = args[at];
if (verb === "rev-parse") console.log(${JSON.stringify("__SHA__")});
if (verb === "push") {
  const [from, to] = args[args.length - 1].split(":");
  const world = JSON.parse(readFileSync(dir + "/world.json", "utf8"));
  world.pushed[to.replace("refs/heads/", "")] = from === "HEAD" ? ${JSON.stringify("__SHA__")} : from;
  if (to === "refs/heads/main" && !world.mergeUnseen)
    for (const pr of world.prs) if (pr.state === "OPEN" && pr.oid === from) pr.state = "MERGED";
  writeFileSync(dir + "/world.json", JSON.stringify(world));
}
`;

let case_ = 0;
/** A world for one run: the stubs first on the PATH, then the system's (for bash, awk, grep and bun). */
const stubbed = (world: World, sha: string) => {
  const dir = join(base, `case-${(case_ += 1)}`);
  rmSync(dir, { recursive: true, force: true });
  spawnSync("mkdir", ["-p", dir]);
  writeFileSync(join(dir, "world.json"), JSON.stringify({ ...world, pushed: {} }));
  writeFileSync(join(dir, "calls.log"), "");
  for (const [name, source] of [
    ["gh", GH],
    /* `forca pr create` opens a PR in the same world; `gh pr create` is refused where the scripts run */
    ["forca", GH.replace('"gh "', '"forca "')],
    ["git", GIT],
    ["sleep", "#!/bin/sh\nexit 0\n"],
  ] as const) {
    writeFileSync(join(dir, name), source.replaceAll("__DIR__", dir).replaceAll("__SHA__", sha));
    chmodSync(join(dir, name), 0o755);
  }
  const env = { ...process.env, PATH: `${dir}:${process.env["PATH"] ?? ""}` };
  return {
    run: (script: string, ...args: ReadonlyArray<string>) => {
      const done = spawnSync("bash", [join(tools, script), ...args], { env, encoding: "utf8" });
      return `${done.stdout}${done.stderr}exit ${done.status}\n`;
    },
    /** What `main` was pushed to, `undefined` when it was not. */
    main: (): string | undefined => {
      const after: { readonly pushed: Record<string, string> } = JSON.parse(
        readFileSync(join(dir, "world.json"), "utf8"),
      );
      return after.pushed["main"];
    },
    calls: () => readFileSync(join(dir, "calls.log"), "utf8"),
  };
};

const PASSED: ReadonlyArray<readonly [string, string]> = [
  ["check", "pass"],
  ["atip", "pass"],
];

test("ff.sh does not take the checks of a merged PR of the same name: main stays where it was", () => {
  const gh = stubbed(
    {
      prs: [{ number: 43, head: "land/emotions", state: "MERGED", oid: OLD }],
      checks: { [OLD]: PASSED },
    },
    LANDED,
  );
  const said = gh.run("ff.sh", "emotions", LANDED);
  expect(gh.main()).toBeUndefined();
  expect(said).toContain("land/emotions has no open PR");
});

test("ff.sh does not take the checks of a closed PR of the same name", () => {
  const gh = stubbed(
    {
      prs: [{ number: 44, head: "land/emotions", state: "CLOSED", oid: OLD }],
      checks: { [OLD]: PASSED },
    },
    LANDED,
  );
  const said = gh.run("ff.sh", "emotions", LANDED);
  expect(gh.main()).toBeUndefined();
  expect(said).toContain("land/emotions has no open PR");
});

test("ff.sh stops when the open PR's head is another commit than the one pushed, and says which", () => {
  const gh = stubbed(
    {
      prs: [
        { number: 43, head: "land/emotions", state: "MERGED", oid: OLD },
        { number: 81, head: "land/emotions", state: "OPEN", oid: OLD },
      ],
      checks: { [OLD]: PASSED },
    },
    LANDED,
  );
  const said = gh.run("ff.sh", "emotions", LANDED);
  expect(gh.main()).toBeUndefined();
  expect(said).toContain(`PR #81 of land/emotions is at ${OLD}, not ${LANDED}`);
});

test("ff.sh fast-forwards main to the pushed commit once every check of its open PR passed", () => {
  const gh = stubbed(
    {
      prs: [
        { number: 43, head: "land/emotions", state: "MERGED", oid: OLD },
        { number: 81, head: "land/emotions", state: "OPEN", oid: LANDED },
      ],
      checks: { [OLD]: PASSED, [LANDED]: PASSED },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("FF-PUSHED");
  expect(gh.main()).toBe(LANDED);
});

const DELETE = `git push -q --force-with-lease=refs/heads/land/emotions:${LANDED} public :refs/heads/land/emotions`;

test("ff.sh deletes the branch it landed, at the commit it landed", () => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
      checks: { [LANDED]: PASSED },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("BRANCH-DELETED: land/emotions");
  expect(gh.calls()).toContain(DELETE);
});

test.each([
  ["GitHub has not said the PR is merged", { mergeUnseen: true }, []],
  [
    "an open PR is to be merged into it",
    {},
    [{ number: 82, head: "land/next", state: "OPEN", oid: OLD, base: "land/emotions" }],
  ],
] as const)("ff.sh keeps the branch it landed while %s", (_reason, over, others) => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }, ...others],
      checks: { [LANDED]: PASSED },
      ...over,
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("BRANCH-KEPT: land/emotions");
  expect(gh.main()).toBe(LANDED);
  expect(gh.calls()).not.toContain(DELETE);
});

test("ff.sh does not fast-forward when all checks skipped", () => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
      checks: { [LANDED]: [["main-failed", "skipping"]] },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("NOT-MERGED");
  expect(gh.main()).toBeUndefined();
});

test("ff.sh waits for checks to appear and allows optional jobs to skip", () => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
      checks: { [LANDED]: [...PASSED, ["main-failed", "skipping"]] },
      checkDelay: 1,
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("FF-PUSHED");
  expect(gh.main()).toBe(LANDED);
});

test("ff.sh does not wait for another agent's review that has not been given", () => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
      checks: { [LANDED]: [...PASSED, ["agent-review", "pending"]] },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("FF-PUSHED");
  expect(gh.main()).toBe(LANDED);
});

test.each([
  ["check is missing", [["atip", "pass"]]],
  [
    "atip skipped",
    [
      ["check", "pass"],
      ["atip", "skipping"],
    ],
  ],
  ["a check was cancelled", [...PASSED, ["e2e", "cancel"]]],
  ["another agent's review says no", [...PASSED, ["agent-review", "fail"]]],
] as const)("ff.sh does not fast-forward when %s", (_reason, checks) => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
      checks: { [LANDED]: checks },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("NOT-MERGED");
  expect(gh.main()).toBeUndefined();
});

test("ff.sh stops after six retries if no checks appear", () => {
  const gh = stubbed(
    {
      prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
      checks: {},
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("NOT-MERGED: no checks reported");
  expect(gh.main()).toBeUndefined();
  expect(gh.calls().match(/^gh pr checks /gm)).toHaveLength(7);
});

test("ff.sh does not fast-forward when a check of the pushed commit failed, though the merged PR's passed", () => {
  const gh = stubbed(
    {
      prs: [
        { number: 43, head: "land/emotions", state: "MERGED", oid: OLD },
        { number: 81, head: "land/emotions", state: "OPEN", oid: LANDED },
      ],
      checks: {
        [OLD]: PASSED,
        [LANDED]: [...PASSED, ["e2e", "fail"]],
      },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("NOT-MERGED");
  expect(gh.main()).toBeUndefined();
});

test("ff.sh reads the open PR of this repository, not a fork's of the same branch name at another commit", () => {
  const gh = stubbed(
    {
      prs: [
        { number: 90, head: "land/emotions", state: "OPEN", oid: OLD, fork: true },
        { number: 81, head: "land/emotions", state: "OPEN", oid: LANDED },
      ],
      checks: { [OLD]: [["check", "fail"]], [LANDED]: PASSED },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("FF-PUSHED");
  expect(gh.main()).toBe(LANDED);
});

test("ff.sh does not take the checks of a fork's PR at the pushed commit when this repository has no open PR", () => {
  const gh = stubbed(
    {
      prs: [{ number: 90, head: "land/emotions", state: "OPEN", oid: LANDED, fork: true }],
      checks: { [LANDED]: PASSED },
    },
    LANDED,
  );
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("land/emotions has no open PR");
  expect(gh.main()).toBeUndefined();
});

test("land.sh opens its own PR when a fork has an open PR of the same branch name", () => {
  const gh = stubbed(
    {
      prs: [{ number: 90, head: "land/emotions", state: "OPEN", oid: OLD, fork: true }],
      checks: { [OLD]: PASSED, [LANDED]: PASSED },
    },
    LANDED,
  );
  const worktree = join(base, "worktree");
  if (!existsSync(worktree)) spawnSync("mkdir", ["-p", worktree]);
  expect(gh.run("land.sh", worktree, "emotions", "title", "body")).toContain("FF-PUSHED");
  expect(gh.calls()).toContain(
    "forca pr create --repo journeyWorker/nabom-log --base main --head land/emotions",
  );
  expect(gh.main()).toBe(LANDED);
});

test("land.sh opens a new PR when the branch's only PR is merged, and main waits for that PR's own checks", () => {
  const gh = stubbed(
    {
      prs: [{ number: 43, head: "land/emotions", state: "MERGED", oid: OLD }],
      checks: {
        [OLD]: PASSED,
        [LANDED]: [...PASSED, ["e2e", "fail"]],
      },
    },
    LANDED,
  );
  const worktree = join(base, "worktree");
  if (!existsSync(worktree)) spawnSync("mkdir", ["-p", worktree]);
  const said = gh.run("land.sh", worktree, "emotions", "title", "body");
  expect(gh.calls()).toContain(
    "forca pr create --repo journeyWorker/nabom-log --base main --head land/emotions",
  );
  expect(said).toContain("NOT-MERGED");
  expect(gh.main()).toBeUndefined();
});
/** A PR whose release-only jobs skipped, and the runs of the workflow that GitHub already has. */
const SKIPPED_E2E = (runs?: World["runs"]): World => ({
  prs: [{ number: 81, head: "land/emotions", state: "OPEN", oid: LANDED }],
  checks: { [LANDED]: [...PASSED, ["e2e", "skipping"]] },
  ...(runs === undefined ? {} : { runs }),
});
const run = (over: Partial<Run>): Run => ({
  headSha: LANDED,
  event: "workflow_dispatch",
  conclusion: "success",
  url: "https://github.com/journeyWorker/nabom-log/actions/runs/7",
  ...over,
});
const DISPATCH = "gh workflow run CI -R journeyWorker/nabom-log --ref main";

test("ff.sh starts no run on main when a manual run of the pushed commit passed, and prints that run", () => {
  const gh = stubbed(SKIPPED_E2E([run({})]), LANDED);
  const said = gh.run("ff.sh", "emotions", LANDED);
  expect(said).toContain("MAIN-CI-ALREADY-PASSED: " + run({}).url);
  expect(gh.calls()).not.toContain("gh workflow run");
  expect(gh.main()).toBe(LANDED);
});

test.each([
  ["no run yet", []],
  ["a failed manual run", [run({ conclusion: "failure" })]],
  ["a manual run of another commit", [run({ headSha: OLD })]],
  ["only the pull request's run", [run({ event: "pull_request" })]],
  ["a list that cannot be read", undefined],
] as const)("ff.sh starts the run on main with %s", (_reason, runs) => {
  const gh = stubbed(SKIPPED_E2E(runs), LANDED);
  expect(gh.run("ff.sh", "emotions", LANDED)).toContain("MAIN-CI-DISPATCHED");
  expect(gh.calls()).toContain(DISPATCH);
});

test("ff.sh ends in failure when the run on main was refused, with main and the branch done", () => {
  const gh = stubbed({ ...SKIPPED_E2E([]), dispatchFails: true }, LANDED);
  const said = gh.run("ff.sh", "emotions", LANDED);
  expect(said).toContain("exit 1");
  expect(said).toContain("BRANCH-DELETED: land/emotions");
  expect(gh.main()).toBe(LANDED);
});
