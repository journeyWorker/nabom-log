/**
 * A copy of this checkout to run the checks that write files in (`check:seeded`) or that must not depend on what else
 * happens in the tree (the real-tree tests). The copy is every file git knows of or would add (tracked, and untracked
 * but not ignored), as they are on disk now, so uncommitted work is checked too and is only ever read. Dependencies
 * are installed afresh from the lockfile. The copy lives under `$TMPDIR` (never inside the checkout) and is removed
 * afterwards, also when the run is interrupted. Nothing here writes to `repo`.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

/** The files of the checkout as the copy takes them: git's tracked and untracked-not-ignored, minus what is gone from disk. */
export const checkoutFiles = (repo: string): ReadonlyArray<string> => {
  const listed = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: repo,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    },
  );
  if (listed.status !== 0) throw new Error(`git ls-files failed in ${repo}: ${listed.stderr}`);
  return listed.stdout
    .split("\0")
    .filter(
      (path) =>
        path !== "" && existsSync(join(repo, path)) && !lstatSync(join(repo, path)).isDirectory(),
    );
};

/** Runs `use` on a scratch copy of `repo` and removes the copy. The copy's path is passed to `use`. */
export const withScratchCheckout = async <A>(
  repo: string,
  use: (root: string) => Promise<A>,
): Promise<A> => {
  const base = resolve(process.env["TMPDIR"] ?? tmpdir());
  const from = resolve(repo);
  if (base === from || base.startsWith(from + sep))
    throw new Error(
      `the scratch checkout would be inside the checkout (${base}): set TMPDIR to a directory outside it`,
    );
  mkdirSync(base, { recursive: true });
  const root = mkdtempSync(join(base, "nabom-scratch-"));
  const remove = (): void => rmSync(root, { recursive: true, force: true });
  const interrupt = (): never => {
    remove();
    process.exit(130);
  };
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", interrupt);
  try {
    for (const path of checkoutFiles(from)) {
      const target = join(root, path);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(from, path), target);
      chmodSync(target, lstatSync(join(from, path)).mode & 0o777);
    }
    const installed = spawnSync("bun", ["install", "--frozen-lockfile"], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (installed.status !== 0)
      throw new Error(
        `bun install failed in the scratch checkout ${relative(base, root)}:\n${installed.stdout}${installed.stderr}`,
      );
    return await use(root);
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
    remove();
  }
};
