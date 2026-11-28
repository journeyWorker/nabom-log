import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";
import { withScratchCheckout } from "../lib/scratch-checkout.ts";

const base = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "scratch-checkout-test-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const run = (cwd: string, program: string, ...args: ReadonlyArray<string>) => {
  const done = spawnSync(program, args, { cwd, encoding: "utf8" });
  if (done.status !== 0)
    throw new Error(`${program} ${args.join(" ")}: ${done.stdout}${done.stderr}`);
};

/** A small checkout with a tracked file, an untracked one that is not ignored, an ignored one and a file edited after the commit. */
const checkout = (): string => {
  const repo = join(base, "repo");
  mkdirSync(join(repo, "src"), { recursive: true });
  writeFileSync(join(repo, "package.json"), '{ "name": "tiny", "version": "0.0.0" }\n');
  writeFileSync(join(repo, ".gitignore"), "ignored.txt\n");
  writeFileSync(join(repo, "src/tracked.ts"), "export const a = 1;\n");
  run(repo, "git", "init", "-q");
  run(repo, "bun", "install");
  run(repo, "git", "add", ".");
  run(
    repo,
    "git",
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.test",
    "commit",
    "-q",
    "-m",
    "x",
  );
  writeFileSync(join(repo, "src/tracked.ts"), "export const a = 2;\n");
  writeFileSync(join(repo, "src/untracked.ts"), "export const b = 1;\n");
  writeFileSync(join(repo, "ignored.txt"), "no\n");
  return repo;
};

test("app.seeded.03: a copy holds the files as they are now, files written in it stay in it, and the checkout is as it was", async () => {
  const repo = checkout();
  const files = ["package.json", "src/tracked.ts", "src/untracked.ts"].map(
    (path) => [path, readFileSync(join(repo, path), "utf8")] as const,
  );
  let copy = "";
  await withScratchCheckout(repo, async (root) => {
    copy = root;
    expect(root.startsWith(repo)).toBe(false);
    // uncommitted work is in the copy, what git ignores is not
    expect(readFileSync(join(root, "src/tracked.ts"), "utf8")).toBe("export const a = 2;\n");
    expect(existsSync(join(root, "src/untracked.ts"))).toBe(true);
    expect(existsSync(join(root, "ignored.txt"))).toBe(false);
    // what a seed writes, and what it removes, is the copy's
    writeFileSync(join(root, "src/__seeded_x.ts"), "export const x = 1;\n");
    rmSync(join(root, "src/tracked.ts"));
  });
  expect(existsSync(copy)).toBe(false);
  expect(existsSync(join(repo, "src/__seeded_x.ts"))).toBe(false);
  for (const [path, text] of files) expect(readFileSync(join(repo, path), "utf8")).toBe(text);
  expect(readFileSync(join(repo, "ignored.txt"), "utf8")).toBe("no\n");
}, 120_000);

test("app.seeded.03: a copy that would be made inside the checkout is refused", async () => {
  const repo = checkout();
  const saved = process.env["TMPDIR"];
  process.env["TMPDIR"] = join(repo, "scratch");
  try {
    await expect(withScratchCheckout(repo, () => Promise.resolve(1))).rejects.toThrow(
      /inside the checkout/,
    );
  } finally {
    if (saved === undefined) delete process.env["TMPDIR"];
    else process.env["TMPDIR"] = saved;
  }
  expect(existsSync(join(repo, "scratch"))).toBe(false);
}, 120_000);
