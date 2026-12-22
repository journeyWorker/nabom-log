import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "../..");

/** A command this repo installs (`vp`, `cf`). */
export const bin = (name: string): string => resolve(ROOT, "node_modules/.bin", name);

export interface RunOptions {
  /** Where it runs; the root of the repo when not said. */
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
}

/** Runs a command with its output on this terminal. A command that fails ends the script with its exit code. */
export const run = (
  command: string,
  args: ReadonlyArray<string>,
  { cwd = ROOT, env = process.env }: RunOptions = {},
): void => {
  const { status } = spawnSync(command, [...args], { cwd, env, stdio: "inherit" });
  if (status !== 0) {
    console.error(`${command} ${args.join(" ")} failed (exit ${String(status)})`);
    process.exit(status ?? 1);
  }
};
