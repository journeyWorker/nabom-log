/**
 * The three public values of PostHog the builds are given (docs/agents/telemetry.md): `POSTHOG_KEY` (the project's ingest
 * key, which is in every page that sends an event), `POSTHOG_HOST` (the ingest host) and `POSTHOG_PROXY` (the address the web
 * app sends through, `https://track.chorok.day`). They are read from the environment, else from the `.env` of this checkout,
 * else from the `.env` of the main checkout (a worktree has none of its own). Nothing else of a `.env` is read: it holds
 * secrets. With no key there is no telemetry: a build with none sends nothing.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const NAMES = ["POSTHOG_KEY", "POSTHOG_HOST", "POSTHOG_PROXY"] as const;

export interface PostHogEnv {
  readonly key: string;
  readonly host: string;
  readonly proxy: string;
}

const git = (...args: ReadonlyArray<string>): string =>
  spawnSync("git", [...args], { cwd: ROOT, encoding: "utf8" }).stdout.trim();

/** The `.env` files to look in: this checkout's, and the main checkout's when this is a worktree. */
const envFiles = (): ReadonlyArray<string> => {
  const common = git("rev-parse", "--path-format=absolute", "--git-common-dir");
  return [resolve(ROOT, ".env"), ...(common === "" ? [] : [resolve(dirname(common), ".env")])];
};

const valueOf = (name: string): string | undefined => {
  const given = process.env[name];
  if (given !== undefined && given !== "") return given;
  for (const file of envFiles()) {
    if (!existsSync(file)) continue;
    const line = readFileSync(file, "utf8")
      .split("\n")
      .find((each) => each.startsWith(`${name}=`));
    const value = line
      ?.slice(name.length + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (value !== undefined && value !== "") return value;
  }
  return undefined;
};

/** The values, or `undefined` when there is no key. The host and the proxy default to PostHog's own US host. */
export const posthogEnv = (): PostHogEnv | undefined => {
  const found = Object.fromEntries(NAMES.map((name) => [name, valueOf(name)]));
  const key = found["POSTHOG_KEY"];
  if (key === undefined) return undefined;
  const host = found["POSTHOG_HOST"] ?? "https://us.i.posthog.com";
  return { key, host, proxy: found["POSTHOG_PROXY"] ?? host };
};

/** The commit a build is made from, short; `unknown` where git does not say. */
export const buildId = (): string => {
  const id = git("rev-parse", "--short", "HEAD");
  return id === "" ? "unknown" : id;
};
