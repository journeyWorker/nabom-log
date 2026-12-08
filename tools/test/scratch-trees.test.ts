/** The failure scenarios of the checks, each on a scratch tree: nothing here touches the checkout. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";

const REPO = resolve(import.meta.dirname, "..", "..");
// os.tmpdir() follows $TMPDIR: the external volume on the operator's Mac, the job's directory in CI
const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-checks-"));
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

/** A scratch tree holding `files` (path -> text). */
const tree = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(join(scratchRoot, "tree-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};

const bun = (...args: ReadonlyArray<string>) => {
  const run = spawnSync("bun", args, { cwd: REPO, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
};

const CHECKS = [
  "typecheck",
  "lint",
  "fmt:check",
  "check:arch",
  "check:workerd",
  "check:fsd",
  "gen:check",
];

test("app.checks.02: a check whose script is not configured fails by name and the others still run", () => {
  const scripts = Object.fromEntries(
    CHECKS.filter((step) => step !== "lint").map((step) => [
      step,
      `echo ran > ran-${step.replace(":", "-")}`,
    ]),
  );
  const root = tree({ "package.json": JSON.stringify({ name: "scratch", scripts }) });
  const { status, output } = bun("tools/check.ts", "--root", root);
  expect(output).toContain("check not configured: lint");
  expect(output).not.toContain("check not configured: typecheck");
  for (const step of CHECKS.filter((name) => name !== "lint"))
    expect(existsSync(join(root, `ran-${step.replace(":", "-")}`)), step).toBe(true);
  expect(existsSync(join(root, "ran-lint"))).toBe(false);
  expect(status).toBe(1);
});

test("app.checks.03: a source file of 601 lines fails max-file-lines with its path and line count", () => {
  const long = Array.from(
    { length: 601 },
    (_, index) => `export const x${index} = ${index};\n`,
  ).join("");
  const compiler = {
    "tsconfig.json": readFileSync(join(REPO, "tsconfig.json"), "utf8"),
    "tsconfig.base.json": readFileSync(join(REPO, "tsconfig.base.json"), "utf8"),
  };
  const root = tree({
    ...compiler,
    "packages/domain/src/long.ts": long,
  });
  const { status, output } = bun("tools/arch-check/main.ts", "--root", root);
  expect(output).toMatch(/max-file-lines: packages\/domain\/src\/long\.ts:601 601 lines/);
  expect(status).toBe(1);
  // a file of exactly 600 lines is within the limit
  const within = tree({
    ...compiler,
    "packages/domain/src/long.ts": long.split("\n").slice(0, 600).join("\n") + "\n",
  });
  const ok = bun("tools/arch-check/main.ts", "--root", within);
  expect(ok.output).not.toContain("max-file-lines");
  expect(ok.output).toContain("check:arch:");
});

test("app.checks.04: a bun.lock with two workerd versions fails and names both", () => {
  const entry = (key: string, id: string) => `    "${key}": ["${id}", "", {}, "sha512-x"],\n`;
  const lock = `{\n  "lockfileVersion": 1,\n  "packages": {\n${entry("miniflare", "miniflare@5.20261117.0-beta")}${entry("workerd", "workerd@1.20261117.1")}${entry("wrangler/workerd", "workerd@1.20260730.1")}  },\n}\n`;
  const { status, output } = bun("tools/check-workerd.ts", "--root", tree({ "bun.lock": lock }));
  expect(output).toContain("1.20261117.1");
  expect(output).toContain("1.20260730.1");
  expect(status).toBe(1);
});

test("app.seeded.02: a check that does not fail on its seed makes check:seeded fail and name it", () => {
  const seeds = `export const SEEDS = [
  { check: "toy check that catches", tree: "scratch", files: { "a.txt": "x" }, command: ["sh", "-c", "echo toy-rule; exit 1"], expect: "toy-rule" },
  { check: "toy check that stays quiet", tree: "scratch", files: { "a.txt": "x" }, command: ["true"], expect: "toy-rule" },
];\n`;
  const root = tree({ "toy-seeds.ts": seeds });
  const { status, output } = bun("tools/seeded/run.ts", "--seeds", join(root, "toy-seeds.ts"));
  expect(output).toContain("ok   toy check that catches");
  expect(output).toContain("MISS toy check that stays quiet");
  expect(output).toMatch(/1 check\(s\) did not fail[\s\S]*- toy check that stays quiet/);
  expect(status).toBe(1);
});
