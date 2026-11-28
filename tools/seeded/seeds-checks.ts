/** Seeds for `check:workerd` and for `bun run check` itself (a check that is not configured). All run on scratch trees. */
import { STEPS } from "../check.ts";
import type { Seed } from "./seed.ts";

const lock = (entries: Record<string, string>): string =>
  `{\n  "lockfileVersion": 1,\n  "packages": {\n${Object.entries(entries)
    .map(([key, id]) => `    "${key}": ["${id}", "", {}, "sha512-seeded"],\n`)
    .join("")}  },\n}\n`;

const WORKERD = ["bun", "{repo}/tools/check-workerd.ts", "--root", "{root}"];

const checkScripts = (without: string): string =>
  JSON.stringify({
    name: "seeded",
    scripts: Object.fromEntries(
      STEPS.filter((step) => step !== without).map((step) => [step, "true"]),
    ),
  });

export const CHECKS_SEEDS: ReadonlyArray<Seed> = [
  {
    check: "check:workerd: two workerd versions locked",
    tree: "scratch",
    files: {
      "bun.lock": lock({
        miniflare: "miniflare@5.20261117.0-beta",
        workerd: "workerd@1.20261117.1",
        "@cloudflare/workerd-darwin-arm64": "@cloudflare/workerd-darwin-arm64@1.20261117.1",
        "wrangler/workerd": "workerd@1.20260730.1",
      }),
    },
    command: WORKERD,
    expect: ["workerd: 2 versions are locked", "1.20261117.1", "1.20260730.1"],
  },
  {
    check: "check:workerd: two miniflare versions locked",
    tree: "scratch",
    files: {
      "bun.lock": lock({
        miniflare: "miniflare@5.20261117.0-beta",
        "wrangler/miniflare": "miniflare@4.20260730.0",
        workerd: "workerd@1.20261117.1",
      }),
    },
    command: WORKERD,
    expect: ["miniflare: 2 versions are locked", "5.20261117.0-beta", "4.20260730.0"],
  },
  {
    check: "check:workerd: a lockfile with no workerd is not a pass",
    tree: "scratch",
    files: { "bun.lock": lock({ miniflare: "miniflare@5.20261117.0-beta" }) },
    command: WORKERD,
    expect: "could not run",
  },
  {
    check: "check: a check that is not configured fails by name",
    tree: "scratch",
    files: { "package.json": checkScripts("lint") },
    command: ["bun", "{repo}/tools/check.ts", "--root", "{root}"],
    expect: "check not configured: lint",
  },
  {
    check: "gen:check: a generated file that is not the generator's output",
    tree: "scratch",
    files: { "docs/api/operations.json": "[]\n" },
    command: ["bun", "{repo}/tools/gen.ts", "--check", "--root", "{root}"],
    expect: "gen:check: not the generator's output: docs/api/operations.json",
  },
];
