/**
 * Shape and colour have roles (brief ds-base F4): a corner is `none`, `full` or one of four role names, a screen writes no
 * palette step, red is the colour of a calendar's Sunday and of an error or a deletion and of nothing else. A tilt is a
 * decoration and nothing checks it (D93). The arch rules read the source for the first two; the last is read here, as a
 * source check, from the classes the screens write. Each is asked of the real tree (it passes) and of a scratch tree
 * written wrong (it does not).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";
import type { ArchRule, Violation } from "../arch-check/rule.ts";
import { RULES } from "../arch-check/rules.ts";
import {
  dateColourRoles,
  errorColourRoles,
  filledDestructive,
  noPrimitiveColor,
  noRetiredToken,
  radiusRoles,
  rowColourRoles,
} from "../arch-check/rules-style.ts";

const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-design-"));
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

const found = (rule: ArchRule, root: string): ReadonlyArray<Violation> => rule.run([], { root });

const locations = (rule: ArchRule, root: string): ReadonlyArray<string> =>
  found(rule, root).map(({ path, line }) => `${path}:${line}`);

describe("app.design.09: a shape or a colour outside its role is reported", () => {
  test("app.design.09: a corner of the scale and a bare corner in a screen are reported with their file and line; the roles are not", () => {
    const wrong = tree({
      "apps/web/src/pages/seeded/ui/card.tsx":
        'export const A = () => <div className="rounded-md" />;\nexport const B = () => <div className="rounded" />;\n',
      "apps/web/src/pages/seeded/ui/right.tsx":
        'export const D = () => <div className="rounded-chip rounded-control rounded-surface rounded-sheet rounded-full rounded-none" />;\n',
    });
    expect(
      found(radiusRoles, wrong).map(({ rule, path, line }) => `${rule} ${path}:${line}`),
    ).toEqual([
      "radius-roles apps/web/src/pages/seeded/ui/card.tsx:1",
      "radius-roles apps/web/src/pages/seeded/ui/card.tsx:2",
    ]);
  });

  test("app.design.09: a palette step, a Tailwind colour and a variable of the palette in a screen are reported; a role is not", () => {
    const wrong = tree({
      "apps/web/src/pages/seeded/ui/colours.tsx":
        'export const A = () => <i className="bg-green-500" />;\nexport const B = () => <i className="text-red-600" />;\nexport const C = () => <i style={{ color: "var(--stone-100)" }} />;\nexport const D = () => <i className="bg-primary text-destructive text-muted-foreground" />;\n',
    });
    expect(found(noPrimitiveColor, wrong).map(({ line }) => line)).toEqual([1, 2, 3]);
  });

  test("app.design.09: Sunday's colour in a plan's row, an error's red on a plain line and a filled red button on a screen are reported", () => {
    const wrong = tree({
      "apps/web/src/entities/plan-item/ui/plan-title.tsx":
        'export const A = () => <span className="text-holiday" />;\nexport const B = () => <span className="text-destructive" />;\n',
      "apps/web/src/pages/seeded/ui/note.tsx":
        'export const C = () => <p className="text-label text-destructive">늘 빨간 줄</p>;\nexport const D = () => <Button variant="destructive">지우기</Button>;\n',
    });
    expect(locations(dateColourRoles, wrong)).toEqual([
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:1",
    ]);
    expect(locations(rowColourRoles, wrong)).toEqual([
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:1",
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:2",
    ]);
    expect(locations(errorColourRoles, wrong)).toEqual([
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:2",
      "apps/web/src/pages/seeded/ui/note.tsx:1",
    ]);
    expect(locations(filledDestructive, wrong)).toEqual([
      "apps/web/src/pages/seeded/ui/note.tsx:2",
    ]);
  });

  test("app.design.09: the same colour in a calendar date file and on an alert line is not reported", () => {
    const right = tree({
      "apps/web/src/widgets/day-calendar/ui/day-cell.tsx":
        'export const A = () => <span className="text-holiday" />;\n',
      "apps/web/src/pages/seeded/ui/note.tsx":
        'export const B = () => <p role="alert" className="text-label text-destructive">안 됐어요</p>;\n',
    });
    expect(locations(dateColourRoles, right)).toEqual([]);
    expect(locations(errorColourRoles, right)).toEqual([]);
  });
});

describe("app.design.57: a tilt is a decoration and no check reports it", () => {
  test("app.design.57: a tilted element in a screen is reported by no rule of the check", () => {
    const tilted = tree({
      "apps/web/src/pages/seeded/ui/tilt.tsx":
        'export const A = () => <h1 className="-rotate-1 rotate-3 md:-rotate-[7deg]" />;\n',
    });
    expect(RULES.map((rule) => rule.id)).not.toContain("no-decorative-rotate");
    for (const rule of [radiusRoles, noPrimitiveColor]) expect(found(rule, tilted)).toEqual([]);
  });
});

describe("app.design.58: a palette step left in a file that was brought in is reported", () => {
  test("app.design.58: a palette step left in a file of shared/ui/avara is reported with its file and line", () => {
    const brought = tree({
      "apps/web/src/shared/ui/avara/card.tsx":
        'export const A = () => <div className="bg-card" />;\nexport const B = () => <div className="bg-indigo-500 text-emerald-600" />;\n',
    });
    expect(
      found(noPrimitiveColor, brought).map(({ rule, path, line }) => `${rule} ${path}:${line}`),
    ).toEqual(["no-primitive-color apps/web/src/shared/ui/avara/card.tsx:2"]);
  });
});

test("a removed token cannot leave a time-grid inset or a status colour without CSS", () => {
  const path = "apps/web/src/pages/seeded/ui/timetable.tsx";
  const screen = tree({
    [path]: [
      'export const time = "absolute right-page inset-y-0";',
      'export const footer = "sm:inset-x-page bottom-0";',
      'export const status = "hover:bg-info/45";',
      'export const layer = "bg-scrim";',
      'export const offset = "[right:var(--spacing-page)]";',
      'export const valid = "right-margin inset-x-margin bg-notice bg-stage-overlay";',
      'export const identifier = "time-page data-scrim";',
      "// left-page is retired.",
    ].join("\n"),
  });
  expect(found(noRetiredToken, screen)).toMatchObject([
    { path, line: 1, message: expect.stringContaining("right-margin") },
    { path, line: 2, message: expect.stringContaining("inset-x-margin") },
    { path, line: 3, message: expect.stringContaining("bg-notice") },
    { path, line: 4, message: expect.stringContaining("bg-stage-overlay") },
    { path, line: 5, message: expect.stringContaining("--space-margin") },
  ]);
});
