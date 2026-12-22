/**
 * `bun run check:workerd`: the locked `miniflare` and `workerd` (with its `@cloudflare/workerd-<platform>` binaries)
 * are one version each. `vp dev`, `cf build` and the tests must run on the same workerd (ADR 0001 decision 8);
 * a bump of cf, the vite plugin or miniflare that drags a second one in stops here.
 *
 *   bun run check:workerd               # this repo's bun.lock
 *   bun run check:workerd --root <dir>  # another tree's bun.lock
 *
 * Exit 0 = one version of each, 1 = more than one (named), 2 = the lockfile could not be read or holds no
 * miniflare or no workerd (a check that found nothing is not a pass).
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { field, isRecord, parseJsonc } from "./lib/jsonc.ts";

interface Locked {
  readonly key: string;
  readonly name: string;
  readonly version: string;
}

const GROUPS: ReadonlyArray<{
  readonly label: string;
  readonly isMember: (name: string) => boolean;
}> = [
  { label: "miniflare", isMember: (name) => name === "miniflare" },
  {
    label: "workerd",
    isMember: (name) => name === "workerd" || name.startsWith("@cloudflare/workerd-"),
  },
];

/** The packages of a bun.lock: `"<key>": ["<name>@<version>", ...]`. */
export function lockedPackages(lockText: string): ReadonlyArray<Locked> {
  const packages = field(parseJsonc(lockText), "packages");
  if (!isRecord(packages)) throw new Error("bun.lock has no `packages` table");
  return Object.entries(packages).flatMap(([key, entry]): ReadonlyArray<Locked> => {
    const id: unknown = Array.isArray(entry) ? entry[0] : undefined;
    const at = typeof id === "string" ? id.lastIndexOf("@") : -1;
    return typeof id === "string" && at > 0
      ? [{ key, name: id.slice(0, at), version: id.slice(at + 1) }]
      : [];
  });
}

export interface WorkerdReport {
  /** One line per finding; empty when every group is one version. */
  readonly problems: ReadonlyArray<string>;
  /** Groups with no package at all: the lockfile says nothing about them. */
  readonly missing: ReadonlyArray<string>;
}

export function inspect(lockText: string): WorkerdReport {
  const locked = lockedPackages(lockText);
  const problems: Array<string> = [];
  const missing: Array<string> = [];
  for (const group of GROUPS) {
    const members = locked.filter((entry) => group.isMember(entry.name));
    if (members.length === 0) {
      missing.push(group.label);
      continue;
    }
    const versions = [...new Set(members.map((entry) => entry.version))];
    if (versions.length > 1)
      problems.push(
        [
          `${group.label}: ${versions.length} versions are locked: ${versions.join(", ")}`,
          ...members.map((entry) => `  ${entry.name}@${entry.version} (bun.lock "${entry.key}")`),
        ].join("\n"),
      );
  }
  return { problems, missing };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const rootArgument = rootIndex === -1 ? undefined : args[rootIndex + 1];
  const root =
    rootArgument === undefined ? resolve(import.meta.dirname, "..") : resolve(rootArgument);
  let report: WorkerdReport;
  try {
    report = inspect(readFileSync(join(root, "bun.lock"), "utf8"));
  } catch (error) {
    console.error(`check:workerd could not read ${join(root, "bun.lock")}: ${String(error)}`);
    process.exit(2);
  }
  if (report.missing.length > 0) {
    console.error(
      `check:workerd could not run: bun.lock locks no ${report.missing.join(" and no ")}, so it says nothing about the local workerd`,
    );
    process.exit(2);
  }
  if (report.problems.length > 0) {
    console.log(report.problems.join("\n"));
    console.log(
      "check:workerd: the local workerd is not one version: align cf, @cloudflare/vite-plugin and miniflare",
    );
    process.exit(1);
  }
  console.log("check:workerd: one miniflare and one workerd are locked");
}
