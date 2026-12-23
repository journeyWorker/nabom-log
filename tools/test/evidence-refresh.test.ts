/**
 * `tools/evidence-refresh.ts --from-run` in a repository of its own, with a bare repository as its `public` remote, a
 * stub of `gh` over one CI run and a stub of canon that writes down what it was asked: nothing leaves the machine.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";

const base = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "evidence-refresh-test-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const RUN_ID = "51212981448";
const URL = `https://github.com/journeyWorker/nabom-log/actions/runs/${RUN_ID}`;
const PASSED = '<testsuites failures="0"><testcase name="passes"></testcase></testsuites>';
const FAILED =
  '<testsuites failures="1"><testcase name="fails"><failure message="no"/></testcase></testsuites>';

/** `gh run view` and `gh run download` over `world.json`; like gh, a download does not write over a file. */
const GH = `#!/usr/bin/env bun
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const world = JSON.parse(readFileSync(process.env.WORLD, "utf8"));
const flag = (name) => args[args.indexOf(name) + 1];
if (args[0] !== "run" || args[2] !== "${RUN_ID}" || flag("-R") !== "journeyWorker/nabom-log") process.exit(2);
if (args[1] === "view") console.log(JSON.stringify(world.run));
else if (args[1] === "download") {
  const name = flag("-n");
  const file = flag("-D") + "/" + name + ".xml";
  if (world.artifacts[name] === undefined || existsSync(file)) {
    console.error(existsSync(file) ? "file exists" : "no artifact matches");
    process.exit(1);
  }
  mkdirSync(flag("-D"), { recursive: true });
  writeFileSync(file, world.artifacts[name]);
} else process.exit(2);
`;

const CANON = `#!/usr/bin/env bun
import { writeFileSync } from "node:fs";
writeFileSync(process.env.CANON_LOG, JSON.stringify(process.argv.slice(2)));
`;

const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
};

const git = (cwd: string, ...args: ReadonlyArray<string>): string => {
  const ran = spawnSync("git", [...args], { cwd, env, encoding: "utf8" });
  if (ran.status !== 0) throw new Error(`git ${args.join(" ")}: ${ran.stderr}`);
  return ran.stdout.trim();
};

let case_ = 0;
/** A checkout whose HEAD is on public main, with the run that tested it green and both its reports. */
const world = () => {
  const dir = join(base, `case-${(case_ += 1)}`);
  const repo = join(dir, "repo");
  const bin = join(dir, "bin");
  for (const made of [join(repo, "tools"), join(repo, "node_modules/.bin"), bin])
    mkdirSync(made, { recursive: true });
  copyFileSync(
    join(import.meta.dirname, "../evidence-refresh.ts"),
    join(repo, "tools/evidence-refresh.ts"),
  );
  // the script decodes what gh answers with the checkout's own effect
  symlinkSync(
    join(import.meta.dirname, "../../node_modules/effect"),
    join(repo, "node_modules/effect"),
  );
  writeFileSync(join(bin, "gh"), GH);
  writeFileSync(join(repo, "node_modules/.bin/canon"), CANON);
  chmodSync(join(bin, "gh"), 0o755);
  chmodSync(join(repo, "node_modules/.bin/canon"), 0o755);
  writeFileSync(join(repo, ".gitignore"), "node_modules/\ntest-results/\n");

  git(dir, "init", "--quiet", "--bare", "-b", "main", "public.git");
  git(repo, "init", "--quiet", "-b", "main");
  git(repo, "remote", "add", "public", join(dir, "public.git"));
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "one");
  git(repo, "commit", "--quiet", "--allow-empty", "-m", "two");
  git(repo, "push", "--quiet", "public", "main");
  const head = git(repo, "rev-parse", "HEAD");

  const run = {
    status: "completed",
    conclusion: "success",
    event: "workflow_dispatch",
    headSha: head,
    url: URL,
  };
  const artifacts: Record<string, string> = { "unit-junit": PASSED, "e2e-junit": PASSED };

  const refresh = (...more: ReadonlyArray<string>) => {
    writeFileSync(join(dir, "world.json"), JSON.stringify({ run, artifacts }));
    const ran = spawnSync(
      "bun",
      [
        "tools/evidence-refresh.ts",
        "--from-run",
        RUN_ID,
        "--actor",
        "a",
        "--session",
        "ses_1",
        "--role",
        "implementer",
        ...more,
      ],
      {
        cwd: repo,
        encoding: "utf8",
        env: {
          ...env,
          PATH: `${bin}:${process.env["PATH"] ?? ""}`,
          WORLD: join(dir, "world.json"),
          CANON_LOG: join(dir, "canon.json"),
        },
      },
    );
    const log = join(dir, "canon.json");
    return {
      status: ran.status,
      said: ran.stderr,
      canon: existsSync(log) ? (JSON.parse(readFileSync(log, "utf8")) as Array<string>) : undefined,
    };
  };
  return { repo, head, run, artifacts, refresh };
};

const refused = (ran: { status: number | null; said: string; canon: unknown }, why: RegExp) => {
  expect(ran.said).toMatch(why);
  expect(ran.status).toBe(1);
  expect(ran.canon).toBeUndefined();
};

test("a green run of HEAD is recorded from its two reports, for its commit, with the run's address", () => {
  const { head, refresh } = world();
  const ran = refresh();
  expect(ran.said).toBe("");
  expect(ran.status).toBe(0);
  expect(ran.canon).toEqual([
    "evidence",
    "add-all",
    "--report",
    "junit:test-results/unit-junit.xml",
    "--report",
    "junit:test-results/e2e-junit.xml",
    "--ref",
    URL,
    "--summary",
    "passed in the full CI run",
    "--rev",
    head,
    "--actor",
    "a",
    "--session",
    "ses_1",
    "--role",
    "implementer",
  ]);
});

test("reports an earlier refresh left behind are replaced by the run's", () => {
  const { repo, refresh } = world();
  mkdirSync(join(repo, "test-results"));
  writeFileSync(join(repo, "test-results/unit-junit.xml"), FAILED);
  expect(refresh().status).toBe(0);
  expect(readFileSync(join(repo, "test-results/unit-junit.xml"), "utf8")).toBe(PASSED);
});

test.each([
  ["failed", "completed", "failure"],
  ["was cancelled", "completed", "cancelled"],
  ["is still going", "in_progress", ""],
])("a run that %s is refused", (_, status, conclusion) => {
  const { run, refresh } = world();
  Object.assign(run, { status, conclusion });
  refused(refresh(), /did not end in success/);
});

test("a run of another commit than HEAD is refused", () => {
  const { repo, run, refresh } = world();
  run.headSha = git(repo, "rev-parse", "HEAD~1");
  refused(refresh(), /tested [0-9a-f]{40}, HEAD is/);
});

test("a pull_request run is refused: it tested a merge with the base, not its head", () => {
  const { run, refresh } = world();
  run.event = "pull_request";
  refused(refresh(), /pull_request run/);
});

test("a commit that is not on public main is refused", () => {
  const { repo, run, refresh } = world();
  git(repo, "commit", "--quiet", "--allow-empty", "-m", "not landed");
  run.headSha = git(repo, "rev-parse", "HEAD");
  refused(refresh(), /is not on public main/);
});

test("an uncommitted change to a tracked file is refused", () => {
  const { repo, refresh } = world();
  writeFileSync(join(repo, ".gitignore"), "node_modules/\ntest-results/\nchanged\n");
  refused(refresh(), /uncommitted changes/);
});

test.each(["unit-junit", "e2e-junit"])("a failed test in %s is refused", (name) => {
  const { artifacts, refresh } = world();
  artifacts[name] = FAILED;
  refused(refresh(), new RegExp(`${name} artifact of run ${RUN_ID} has failed tests`));
});

test.each(["unit-junit", "e2e-junit"])(
  "a run without %s is refused, a report left here or not",
  (name) => {
    const { repo, artifacts, refresh } = world();
    delete artifacts[name];
    mkdirSync(join(repo, "test-results"));
    writeFileSync(join(repo, `test-results/${name}.xml`), PASSED);
    refused(refresh(), new RegExp(`has no ${name} artifact`));
  },
);

test.each(["--rev", "--ref", "--repo", "--input"])(
  "%s, which would record something else than the run, is not passed to canon",
  (option) => {
    const { refresh } = world();
    const ran = refresh(option, "HEAD~1");
    expect(ran.said).toContain(`${option} does not go with --from-run`);
    expect(ran.status).toBe(2);
    expect(ran.canon).toBeUndefined();
  },
);
