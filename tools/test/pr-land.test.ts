/**
 * `tools/pr/land.sh` against a stub of `gh`, `forca` and `git` (nothing leaves the machine). The stub keeps PRs as GitHub
 * does: a branch name names every PR that ever had it, open, closed or merged, and a fork's too. bd46e543 once reached
 * main on the checks of PR #43, merged long before under the same branch name; so the merge that is asked for is of this
 * repository's open PR, by its number, and of the pushed commit alone. What has to pass first is GitHub's to hold.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";

const script = join(import.meta.dirname, "../pr/land.sh");
const base = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "pr-land-test-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const LANDED = "bd46e543bd46e543bd46e543bd46e543bd46e543";

interface Pr {
  readonly number: number;
  readonly state: "OPEN" | "CLOSED" | "MERGED";
  /** A PR from a fork of the repository: `--head` names its branch too, as GitHub has no owner in it there. */
  readonly fork?: boolean;
}
interface World {
  /** The PRs that have, or had, the branch `land/emotions`. */
  readonly prs: ReadonlyArray<Pr>;
  readonly mergeRefused?: boolean;
}

/** `gh` and `forca` as far as the script asks them, over the world in `world.json`; each call is written to `calls.log`. */
const HUB = `#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
const dir = import.meta.dirname;
const args = process.argv.slice(2);
appendFileSync(dir + "/calls.log", basename(import.meta.path) + " " + args.join(" ") + "\\n");
const world = JSON.parse(readFileSync(dir + "/world.json", "utf8"));
const flag = (name) => args[args.indexOf(name) + 1];
const verb = args[1];
if (verb === "list") {
  const open = world.prs.filter((pr) => pr.state === "OPEN");
  const rows = open.map((pr) => ({ number: pr.number, isCrossRepository: pr.fork === true }));
  process.stdout.write(spawnSync("jq", ["-r", flag("--jq")], { input: JSON.stringify(rows), encoding: "utf8" }).stdout);
} else if (verb === "create") {
  world.prs.push({ number: Math.max(0, ...world.prs.map((pr) => pr.number)) + 1, state: "OPEN" });
  writeFileSync(dir + "/world.json", JSON.stringify(world));
} else if (verb === "merge") process.exit(world.mergeRefused ? 1 : 0);
else process.exit(2);
`;

/** `git` with no repository behind it: the commit is `LANDED`, and nothing is merged or private. */
const GIT = `#!/bin/sh
echo "git $*" >> "$(dirname "$0")/calls.log"
case "$*" in *rev-parse*) echo ${LANDED} ;; esac
`;

let worlds = 0;
const land = (world: World) => {
  const dir = join(base, `world-${(worlds += 1)}`);
  mkdirSync(dir);
  writeFileSync(join(dir, "world.json"), JSON.stringify(world));
  writeFileSync(join(dir, "calls.log"), "");
  for (const [name, source] of [
    ["gh", HUB],
    ["forca", HUB],
    ["git", GIT],
  ] as const) {
    writeFileSync(join(dir, name), source);
    chmodSync(join(dir, name), 0o755);
  }
  const done = spawnSync("bash", [script, dir, "emotions", "title", "body"], {
    env: { ...process.env, PATH: `${dir}:${process.env["PATH"] ?? ""}` },
    encoding: "utf8",
  });
  return {
    status: done.status,
    said: `${done.stdout}${done.stderr}`,
    calls: readFileSync(join(dir, "calls.log"), "utf8"),
  };
};

const mergeOf = (pr: number): string =>
  `gh pr merge ${pr} -R journeyWorker/nabom-log --auto --rebase --match-head-commit ${LANDED}`;
const CREATE = "forca pr create --repo journeyWorker/nabom-log --base main --head land/emotions";

test("land.sh asks for the merge of the branch's open PR, at the pushed commit, and opens no other", () => {
  const done = land({
    prs: [
      { number: 43, state: "MERGED" },
      { number: 81, state: "OPEN" },
    ],
  });
  expect(done.status).toBe(0);
  expect(done.calls).toContain(mergeOf(81));
  expect(done.calls).not.toContain(CREATE);
});

test.each([
  ["the only PR of the name is merged", { number: 43, state: "MERGED" }],
  ["the only PR of the name is closed", { number: 43, state: "CLOSED" }],
  ["the open PR of the name is a fork's", { number: 43, state: "OPEN", fork: true }],
] as const)(
  "land.sh opens its own PR and asks for the merge of that one when %s",
  (_reason, pr) => {
    const done = land({ prs: [pr] });
    expect(done.status).toBe(0);
    expect(done.calls).toContain(CREATE);
    expect(done.calls).toContain(mergeOf(44));
    expect(done.calls).not.toContain(mergeOf(43));
  },
);

test("land.sh pushes the branch and never main", () => {
  const { calls } = land({ prs: [] });
  expect(calls).toContain("push -q -f public HEAD:refs/heads/land/emotions");
  expect(calls).not.toContain("refs/heads/main");
});

test("land.sh ends in failure and names the PR when GitHub does not take the merge", () => {
  const done = land({ prs: [{ number: 81, state: "OPEN" }], mergeRefused: true });
  expect(done.status).toBe(1);
  expect(done.said).toContain("NOT-ASKED-TO-MERGE: PR #81");
});
