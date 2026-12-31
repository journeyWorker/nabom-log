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

test("the Effect gate is judged on what a tsconfig extends in the repository, and a chain with no plugin fails", () => {
  const plugin = {
    name: "@effect/language-service",
    diagnosticSeverity: {
      floatingEffect: "error",
      outdatedApi: "error",
      missingEffectContext: "error",
      missingEffectError: "error",
      runEffectInsideEffect: "error",
      deterministicKeys: "error",
      schemaNumber: "error",
    },
  };
  const gateOf = (configs: Readonly<Record<string, object>>) =>
    bun(
      "tools/arch-check/main.ts",
      "--no-depcruise",
      "--root",
      tree({
        ...Object.fromEntries(
          Object.entries(configs).map(([path, config]) => [path, JSON.stringify(config)]),
        ),
        "packages/domain/src/one.ts": "export const one = 1;\n",
      }),
    ).output;
  const extending = { extends: "./tsconfig.base.json" };
  expect(
    gateOf({
      "tsconfig.json": extending,
      "tsconfig.base.json": { compilerOptions: { plugins: [plugin] } },
    }),
  ).not.toContain("language-service-gate");
  expect(
    gateOf({ "tsconfig.json": extending, "tsconfig.base.json": { compilerOptions: {} } }),
  ).toMatch(/language-service-gate: tsconfig\.json .*has no @effect\/language-service/);
  expect(
    gateOf({
      "tsconfig.json": extending,
      "tsconfig.base.json": {
        compilerOptions: {
          plugins: [{ ...plugin, diagnosticSeverity: { floatingEffect: "off" } }],
        },
      },
    }),
  ).toMatch(/language-service-gate: tsconfig\.json diagnosticSeverity must make floatingEffect/);
  // the list written nearer replaces the one extended, so an emptied list takes the gate away
  expect(
    gateOf({
      "tsconfig.json": { ...extending, compilerOptions: { plugins: [] } },
      "tsconfig.base.json": { compilerOptions: { plugins: [plugin] } },
    }),
  ).toMatch(/language-service-gate: tsconfig\.json .*has no @effect\/language-service/);
});

test("app.checks.04: a bun.lock with two workerd versions fails and names both", () => {
  const entry = (key: string, id: string) => `    "${key}": ["${id}", "", {}, "sha512-x"],\n`;
  const lock = `{\n  "lockfileVersion": 1,\n  "packages": {\n${entry("miniflare", "miniflare@5.20261217.1")}${entry("workerd", "workerd@1.20261217.1")}${entry("cf/workerd", "workerd@1.20260730.1")}  },\n}\n`;
  const { status, output } = bun("tools/check-workerd.ts", "--root", tree({ "bun.lock": lock }));
  expect(output).toContain("1.20261217.1");
  expect(output).toContain("1.20260730.1");
  expect(status).toBe(1);
});
