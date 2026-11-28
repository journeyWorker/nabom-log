/**
 * The parts stand on Base UI alone (brief ds-base F6): no file of the web uses React Aria or its date package, and the
 * `headless-base` rule of `.dependency-cruiser.cjs` is what keeps it so, here asked of the real tree and of the same four
 * inputs `bun run check:seeded` writes (the seeds are read from `tools/seeded/seeds-depcruise.ts`, not copied). What a
 * person does on the new parts is `apps/web/test/design-base-dom.test.tsx`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { DEPCRUISE_SEEDS } from "../seeded/seeds-depcruise.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-base-"));
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

const OLD_BASE = /react-aria|react-stately|@react-aria|@react-stately|@internationalized/;

/** The lines of the web (`apps/web`, but for what is installed or built) that name the library that is gone: `rg "react-aria|@internationalized" apps/web`. */
const oldBaseIn = (root: string): ReadonlyArray<string> =>
  readdirSync(join(root, "apps/web"), { recursive: true, encoding: "utf8" })
    .filter((path) => !/(^|\/)(node_modules|dist|\.[^/]+)(\/|$)/.test(path))
    .flatMap((path) => {
      let text: string;
      try {
        text = readFileSync(join(root, "apps/web", path), "utf8");
      } catch {
        return [];
      }
      return text
        .split("\n")
        .flatMap((line, index) => (OLD_BASE.test(line) ? [`apps/web/${path}:${index + 1}`] : []));
    });

/** `bun tools/arch-check/main.ts --root <root>`: what it prints, and how it ended. */
const archCheck = (root: string) => {
  const run = spawnSync("bun", [join(ROOT, "tools/arch-check/main.ts"), "--root", root], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
};

const HEADLESS = DEPCRUISE_SEEDS.filter((seed) => seed.check.includes("headless-base"));

/** A scratch tree holding `files` (path -> text) and the repo's tsconfig, which the check reads. */
const tree = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(join(scratchRoot, "tree-"));
  const all = { "tsconfig.json": readFileSync(join(ROOT, "tsconfig.json"), "utf8"), ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};

describe("app.design.12: the web is built on Base UI and nothing of React Aria is left", () => {
  test("app.design.12: no file of apps/web names react-aria, react-stately or @internationalized, and its package lists none", () => {
    expect(oldBaseIn(ROOT)).toEqual([]);
    const manifest = readFileSync(join(ROOT, "apps/web/package.json"), "utf8");
    expect(manifest).toContain('"@base-ui/react"');
    expect(manifest).not.toMatch(OLD_BASE);
  });

  test("app.design.12: the question finds what is left when something is left", () => {
    const root = tree({
      "apps/web/package.json": '{ "dependencies": { "react-aria-components": "1" } }\n',
      "apps/web/src/a.ts": 'import { parseDate } from "@internationalized/date";\n',
    });
    expect(oldBaseIn(root)).toEqual(["apps/web/package.json:1", "apps/web/src/a.ts:1"]);
  });

  test("app.design.12: the real tree has no finding of the headless-base rule", () => {
    const { output } = archCheck(ROOT);
    expect(output).not.toContain("headless-base:");
    expect(output).toMatch(/check:arch: \d+ source files, \d+ modules cruised, \d+ violation\(s\)/);
  }, 180_000);
});

describe("app.design.13: a file that uses React Aria again, or Base UI from a screen, is reported", () => {
  test("app.design.13: the seeds of headless-base are the five inputs of React Aria in shared/ui, @internationalized, Base UI in a screen, react-day-picker in a screen and the wheel picker outside its adapter", () => {
    expect(HEADLESS.map((seed) => seed.check)).toEqual([
      "check:arch: dependency-cruiser headless-base (React Aria, even in shared/ui)",
      "check:arch: dependency-cruiser headless-base (@internationalized, even in shared/ui)",
      "check:arch: dependency-cruiser headless-base (Base UI in a screen)",
      "check:arch: dependency-cruiser headless-base (react-day-picker in a screen)",
      "check:arch: dependency-cruiser headless-base (the wheel picker outside its adapter)",
    ]);
  });

  for (const seed of HEADLESS)
    test(`app.design.13: ${seed.check.replace("check:arch: dependency-cruiser ", "")}: the check fails and names the file that imports it`, () => {
      const { status, output } = archCheck(tree(seed.files));
      expect(output).toContain(seed.expect);
      expect(status).toBe(1);
    }, 120_000);

  test("app.design.13: Base UI imported from shared/ui, where it belongs, is not reported", () => {
    const { output } = archCheck(
      tree({
        "apps/web/src/shared/ui/__ok_drawer.ts":
          'import { Drawer } from "@base-ui/react/drawer";\nexport const drawer = Drawer;\n',
      }),
    );
    expect(output).not.toContain("headless-base:");
  }, 120_000);
});

describe("schedule.time-web.23: the wheel library is imported by its adapter file and by nothing else", () => {
  const WHEEL =
    'import { WheelPicker } from "@ncdai/react-wheel-picker";\nexport const wheel = WheelPicker;\n';

  test("schedule.time-web.23: a part that is not the adapter and a screen that import it are reported by name", () => {
    for (const file of [
      "apps/web/src/shared/ui/__wheel_part.ts",
      "apps/web/src/pages/__wheel_screen.ts",
    ]) {
      const { status, output } = archCheck(tree({ [file]: WHEEL }));
      expect(output).toContain(`headless-base: ${file}`);
      expect(status).toBe(1);
    }
  }, 120_000);

  test("schedule.time-web.23: the adapter file itself, wheel-picker.tsx of shared/ui, is not reported", () => {
    const { output } = archCheck(tree({ "apps/web/src/shared/ui/wheel-picker.tsx": WHEEL }));
    expect(output).not.toContain("headless-base:");
  }, 120_000);

  test("schedule.time-web.23: the real tree imports the package from the adapter alone", () => {
    const importers = readFileSync(join(ROOT, "apps/web/src/shared/ui/wheel-picker.tsx"), "utf8");
    expect(importers).toContain('"@ncdai/react-wheel-picker"');
    expect(oldBaseIn(ROOT)).toEqual([]);
  });
});
