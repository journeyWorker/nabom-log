/**
 * The web's behaviour library is Radix and its one animation library is `motion` (briefs ds-base F6 and avara-redesign
 * F12): no file of the web uses React Aria, its date package, Base UI, the wheel picker or gsap, and a screen imports no
 * headless library. The architecture check owns those rules. These tests exercise the check on scratch trees.
 * What a person does on the parts is
 * `apps/web/test/design-base-dom.test.tsx`.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";

const ROOT = resolve(import.meta.dirname, "../..");
const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-base-"));
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

/** `bun tools/arch-check/main.ts --root <root>`: what it prints, and how it ended. */
const archCheck = (root: string) => {
  const run = spawnSync("bun", [join(ROOT, "tools/arch-check/main.ts"), "--root", root], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
};

/** A scratch tree holding `files` (path -> text) and the repo's tsconfig, which the check reads. */
const tree = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(join(scratchRoot, "tree-"));
  for (const config of ["tsconfig.json", "tsconfig.base.json"])
    copyFileSync(join(ROOT, config), join(root, config));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};

const BASE_UI = 'import { Drawer } from "@base-ui/react/drawer";\nexport const drawer = Drawer;\n';
const GSAP_IMPORT = 'import { gsap } from "gsap";\nexport const tween = gsap;\n';
const RADIX_IMPORT = 'import { Dialog } from "radix-ui";\nexport const dialog = Dialog;\n';

/** A screen or a part that imports what `headless-base` refuses: what it is, the file, its text. */
const HEADLESS = [
  [
    "React Aria, even in shared/ui",
    "apps/web/src/shared/ui/__aria.ts",
    'import { Button } from "react-aria-components";\nexport const button = Button;\n',
  ],
  [
    "@internationalized, even in shared/ui",
    "apps/web/src/shared/ui/__dates.ts",
    'import { parseDate } from "@internationalized/date";\nexport const parse = parseDate;\n',
  ],
  ["Base UI in a screen", "apps/web/src/features/__drawer.ts", BASE_UI],
  ["Radix in a screen", "apps/web/src/pages/__radix.ts", RADIX_IMPORT],
  [
    "react-day-picker in a screen",
    "apps/web/src/pages/__picker.ts",
    'import { DayPicker } from "react-day-picker";\nexport const picker = DayPicker;\n',
  ],
] as const;

describe("app.design.13: a file that uses React Aria again, or Radix or Base UI from a screen, is reported", () => {
  for (const [what, file, text] of HEADLESS)
    test(`app.design.13: headless-base (${what}): the check fails and names the file that imports it`, () => {
      const { status, output } = archCheck(tree({ [file]: text }));
      expect(output).toContain(`headless-base: ${file}`);
      expect(status).toBe(1);
    }, 120_000);

  test("app.design.13: Radix imported from shared/ui, where it belongs, is not reported", () => {
    const { output } = archCheck(tree({ "apps/web/src/shared/ui/__ok_dialog.ts": RADIX_IMPORT }));
    expect(output).not.toContain("headless-base:");
  }, 120_000);
});

describe("app.design.55: gsap is imported by no file", () => {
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

describe("app.design.56: Base UI is imported by no file, the shared components too", () => {
  test("app.design.56: a part file of shared/ui that imports Base UI is reported by name", () => {
    const file = "apps/web/src/shared/ui/__base.ts";
    const { status, output } = archCheck(tree({ [file]: BASE_UI }));
    expect(output).toContain(`headless-base: ${file}`);
    expect(status).toBe(1);
  }, 120_000);

  test("app.design.56: bottom-sheet.tsx, once on the list of the 20, is reported when it imports Base UI", () => {
    const { status, output } = archCheck(
      tree({ "apps/web/src/shared/ui/bottom-sheet.tsx": BASE_UI }),
    );
    expect(output).toContain("headless-base: apps/web/src/shared/ui/bottom-sheet.tsx");
    expect(status).toBe(1);
  }, 120_000);
});
