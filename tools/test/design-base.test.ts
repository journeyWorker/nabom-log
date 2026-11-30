/**
 * The web's behaviour library is Radix and its one animation library is `motion` (briefs ds-base F6 and avara-redesign
 * F12): no file of the web uses React Aria, its date package or gsap, a screen imports no headless library, and only the
 * `shared/ui` files not yet replaced by Avara items import Base UI. The `headless-base` and `one-animation-library` rules
 * of `.dependency-cruiser.cjs` keep it so, here asked of the real tree and of the inputs `bun run check:seeded` writes
 * (the seeds are read from `tools/seeded/seeds-depcruise.ts`, not copied). What a person does on the parts is
 * `apps/web/test/design-base-dom.test.tsx`.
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

const GONE = /react-aria|react-stately|@react-aria|@react-stately|@internationalized|gsap/;

/** The lines of the web (`apps/web`, but for what is installed or built) that name a library that is gone: `rg "react-aria|@internationalized|gsap" apps/web`. */
const goneIn = (root: string): ReadonlyArray<string> =>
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
        .flatMap((line, index) => (GONE.test(line) ? [`apps/web/${path}:${index + 1}`] : []));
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

const OUTSIDE_THE_LIST = "outside the list of the 20";
const HEADLESS = DEPCRUISE_SEEDS.filter((seed) => seed.check.includes("headless-base"));
const GSAP = DEPCRUISE_SEEDS.filter((seed) => seed.check.includes("one-animation-library"));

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

const BASE_UI = 'import { Drawer } from "@base-ui/react/drawer";\nexport const drawer = Drawer;\n';
const GSAP_IMPORT = 'import { gsap } from "gsap";\nexport const tween = gsap;\n';
const RADIX_IMPORT = 'import { Dialog } from "radix-ui";\nexport const dialog = Dialog;\n';

describe("app.design.12: the web stands on Radix and nothing of React Aria or gsap is left", () => {
  test("app.design.12: no file of apps/web names react-aria, react-stately, @internationalized or gsap, and its package lists radix-ui and none of them", () => {
    expect(goneIn(ROOT)).toEqual([]);
    const manifest = readFileSync(join(ROOT, "apps/web/package.json"), "utf8");
    expect(manifest).toContain('"radix-ui"');
    expect(manifest).not.toMatch(GONE);
  });

  test("app.design.12: the question finds what is left when something is left", () => {
    const root = tree({
      "apps/web/package.json":
        '{ "dependencies": { "react-aria-components": "1", "gsap": "3" } }\n',
      "apps/web/src/a.ts": 'import { parseDate } from "@internationalized/date";\n',
    });
    expect(goneIn(root)).toEqual(["apps/web/package.json:1", "apps/web/src/a.ts:1"]);
  });

  test("app.design.12: the real tree has no finding of the headless-base or the one-animation-library rule", () => {
    const { output } = archCheck(ROOT);
    expect(output).not.toContain("headless-base:");
    expect(output).not.toContain("one-animation-library:");
    expect(output).toMatch(/check:arch: \d+ source files, \d+ modules cruised, \d+ violation\(s\)/);
  }, 180_000);
});

describe("app.design.13: a file that uses React Aria again, or Radix or Base UI from a screen, is reported", () => {
  const OF_13 = HEADLESS.filter((seed) => !seed.check.includes(OUTSIDE_THE_LIST));

  test("app.design.13: the seeds of headless-base are the inputs of React Aria in shared/ui, @internationalized, Base UI in a screen, Radix in a screen, react-day-picker in a screen and the wheel picker outside its adapter", () => {
    expect(OF_13.map((seed) => seed.check)).toEqual([
      "check:arch: dependency-cruiser headless-base (React Aria, even in shared/ui)",
      "check:arch: dependency-cruiser headless-base (@internationalized, even in shared/ui)",
      "check:arch: dependency-cruiser headless-base (Base UI in a screen)",
      "check:arch: dependency-cruiser headless-base (Radix in a screen)",
      "check:arch: dependency-cruiser headless-base (react-day-picker in a screen)",
      "check:arch: dependency-cruiser headless-base (the wheel picker outside its adapter)",
    ]);
  });

  for (const seed of OF_13)
    test(`app.design.13: ${seed.check.replace("check:arch: dependency-cruiser ", "")}: the check fails and names the file that imports it`, () => {
      const { status, output } = archCheck(tree(seed.files));
      expect(output).toContain(seed.expect);
      expect(status).toBe(1);
    }, 120_000);

  test("app.design.13: Radix imported from shared/ui, where it belongs, is not reported", () => {
    const { output } = archCheck(tree({ "apps/web/src/shared/ui/__ok_dialog.ts": RADIX_IMPORT }));
    expect(output).not.toContain("headless-base:");
  }, 120_000);
});

describe("app.design.55: gsap is imported by no file", () => {
  test("app.design.55: the seed of one-animation-library is gsap in shared/ui", () => {
    expect(GSAP.map((seed) => seed.check)).toEqual([
      "check:arch: dependency-cruiser one-animation-library",
    ]);
  });

  for (const file of [
    "apps/web/src/shared/ui/__gsap_part.ts",
    "apps/web/src/pages/__gsap_screen.ts",
    "apps/api/src/__gsap_api.ts",
  ])
    test(`app.design.55: ${file} imports gsap: the check fails and names it`, () => {
      const { status, output } = archCheck(tree({ [file]: GSAP_IMPORT }));
      expect(output).toContain(`one-animation-library: ${file}`);
      expect(status).toBe(1);
    }, 120_000);
});

describe("app.design.56: Base UI is imported only by the shared/ui files not yet replaced", () => {
  test("app.design.56: a new part file that imports Base UI is reported by name", () => {
    const seed = HEADLESS.find((each) => each.check.includes(OUTSIDE_THE_LIST));
    expect(seed).toBeDefined();
    const { status, output } = archCheck(tree(seed?.files ?? {}));
    expect(output).toContain(seed?.expect ?? "");
    expect(status).toBe(1);
  }, 120_000);

  test("app.design.56: a file of the list of the 20 (bottom-sheet.tsx) that imports Base UI is not reported, and its twin of another name is", () => {
    const { status, output } = archCheck(
      tree({
        "apps/web/src/shared/ui/bottom-sheet.tsx": BASE_UI,
        "apps/web/src/shared/ui/bottom-sheets.tsx": BASE_UI,
      }),
    );
    expect(output).not.toContain("headless-base: apps/web/src/shared/ui/bottom-sheet.tsx");
    expect(output).toContain("headless-base: apps/web/src/shared/ui/bottom-sheets.tsx");
    expect(status).toBe(1);
  }, 120_000);

  test("app.design.56: the real tree imports Base UI from the list alone", () => {
    const importers = readdirSync(join(ROOT, "apps/web/src"), {
      recursive: true,
      encoding: "utf8",
    }).filter(
      (path) =>
        /\.tsx?$/.test(path) &&
        readFileSync(join(ROOT, "apps/web/src", path), "utf8").includes('"@base-ui/react'),
    );
    expect(importers.length).toBeLessThanOrEqual(20);
    expect(importers.every((path) => path.startsWith("shared/ui/"))).toBe(true);
  });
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
    expect(goneIn(ROOT)).toEqual([]);
  });
});
