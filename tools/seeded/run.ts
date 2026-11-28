/**
 * The harness of `bun run check:seeded`. For each seed it writes the files that break one check, runs the check,
 * requires a non-zero exit and the rule's name in the output, and removes what it wrote again, also when the run is
 * interrupted. A check that stays quiet on its seed is named, and the run exits 1.
 *
 *   bun tools/seeded/run.ts --seeds <module> [--root <repo>]   # the module exports `SEEDS`
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isSeed, type Seed } from "./seed.ts";

export interface SeedResult {
  readonly seed: Seed;
  readonly caught: boolean;
  readonly exit: number | null;
  readonly output: string;
}

/** What is on disk because of the seed being run: removed in `finally`, and by the signal handlers. */
const pending = new Set<() => void>();

/** The directories of `dir` that do not exist yet, outermost first. */
function missingDirs(dir: string): ReadonlyArray<string> {
  const missing: Array<string> = [];
  for (let current = dir; !existsSync(current); current = dirname(current))
    missing.unshift(current);
  return missing;
}

/** The check being run, so an interrupt can stop it before the files it reads are removed. */
let running: ChildProcess | undefined;

/** Runs a command to its end without blocking the event loop (a signal is handled while a check runs). */
function execute(
  program: string,
  args: ReadonlyArray<string>,
  cwd: string,
): Promise<{ readonly status: number | null; readonly output: string }> {
  const { promise, resolve } = Promise.withResolvers<{
    readonly status: number | null;
    readonly output: string;
  }>();
  const child = spawn(program, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  running = child;
  const chunks: Array<Buffer> = [];
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finish = (status: number | null, note: string): void => {
    running = undefined;
    resolve({ status, output: `${Buffer.concat(chunks).toString("utf8")}${note}` });
  };
  child.on("error", (error) => finish(null, String(error)));
  child.on("close", (status) => finish(status, ""));
  return promise;
}

export async function runSeed(seed: Seed, repo: string): Promise<SeedResult> {
  const scratch = seed.tree === "scratch";
  const root = scratch ? mkdtempSync(join(tmpdir(), "seeded-")) : repo;
  const files: Array<string> = [];
  const dirs: Array<string> = [];
  const cleanup = (): void => {
    for (const file of files) rmSync(file, { force: true });
    // deepest first; a directory that holds something else (another agent's work) stays
    for (const dir of dirs.toSorted((a, b) => b.length - a.length)) {
      try {
        rmdirSync(dir);
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ENOTEMPTY")) throw error;
      }
    }
    if (scratch) rmSync(root, { recursive: true, force: true });
  };
  pending.add(cleanup);
  try {
    const write = (path: string, text: string): void => {
      const full = join(root, path);
      dirs.push(...missingDirs(dirname(full)));
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, text);
      files.push(full);
    };
    for (const path of seed.copy ?? []) write(path, readFileSync(join(repo, path), "utf8"));
    for (const [path, text] of Object.entries(seed.files)) write(path, text);
    const [program = "", ...args] = seed.command.map((part) =>
      part.replaceAll("{repo}", repo).replaceAll("{root}", root),
    );
    const run = await execute(program, args, root);
    const output = run.output;
    return {
      seed,
      caught:
        run.status !== null &&
        run.status !== 0 &&
        [seed.expect].flat().every((text) => output.includes(text)),
      exit: run.status,
      output,
    };
  } finally {
    cleanup();
    pending.delete(cleanup);
  }
}

/** Runs every seed, prints one line each, returns the exit code: 0 when every check caught its seed. */
export async function runSeeds(seeds: ReadonlyArray<Seed>, repo: string): Promise<number> {
  const interrupt = (): never => {
    running?.kill("SIGKILL");
    for (const cleanup of pending) cleanup();
    process.exit(130);
  };
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", interrupt);
  const missed: Array<string> = [];
  for (const seed of seeds) {
    const result = await runSeed(seed, repo);
    console.log(`${result.caught ? "ok  " : "MISS"} ${seed.check} (exit ${String(result.exit)})`);
    if (!result.caught) {
      missed.push(seed.check);
      console.log(
        `     expected ${JSON.stringify(seed.expect)} in the output of: ${seed.command.join(" ")}`,
      );
      console.log(result.output.slice(0, 2000));
    }
  }
  if (missed.length === 0) {
    console.log(`every check fails on its seeded violation (${seeds.length} seeds)`);
    return 0;
  }
  console.log(`${missed.length} check(s) did not fail on their seeded violation:`);
  for (const check of missed) console.log(`  - ${check}`);
  return 1;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const seedsIndex = args.indexOf("--seeds");
  const rootIndex = args.indexOf("--root");
  const seedsPath = seedsIndex === -1 ? undefined : args[seedsIndex + 1];
  if (seedsPath === undefined) {
    console.error("usage: bun tools/seeded/run.ts --seeds <module> [--root <repo>]");
    process.exit(2);
  }
  const repo =
    rootIndex === -1
      ? resolve(import.meta.dirname, "..", "..")
      : resolve(args[rootIndex + 1] ?? ".");
  // dynamic: the seed module is named on the command line (the tests pass a toy one), so no static import can name it
  const loaded: unknown = await import(pathToFileURL(resolve(seedsPath)).href);
  const seeds: unknown =
    typeof loaded === "object" && loaded !== null && "SEEDS" in loaded ? loaded.SEEDS : undefined;
  if (!Array.isArray(seeds) || !seeds.every(isSeed)) {
    console.error(`${seedsPath} must export SEEDS: an array of seeds`);
    process.exit(2);
  }
  process.exit(await runSeeds(seeds, repo));
}
