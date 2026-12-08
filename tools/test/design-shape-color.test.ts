/**
 * Shape and colour have roles (brief ds-base F4): a corner is `none`, `full` or one of four role names, a screen writes no
 * palette step, red is the colour of a calendar's Sunday and of an error or a deletion and of nothing else. A tilt is a
 * decoration and nothing checks it (D93). The arch rules read the source for the first two; the last is read here, as a
 * source check, from the classes the screens write. Each is asked of the real tree (it passes) and of a scratch tree
 * written wrong (it does not).
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";
import type { ArchRule, Violation } from "../arch-check/rule.ts";
import { RULES } from "../arch-check/rules.ts";
import { noPrimitiveColor, noRetiredToken, radiusRoles } from "../arch-check/rules-style.ts";

const ROOT = resolve(import.meta.dirname, "../..");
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

/** The files of `apps/web/src` under `root` that are code, with their lines. */
const sourcesOf = (
  root: string,
): ReadonlyArray<{ readonly path: string; readonly lines: ReadonlyArray<string> }> =>
  readdirSync(join(root, "apps/web/src"), { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path) && !path.endsWith(".gen.ts"))
    .map((path) => ({
      path: `apps/web/src/${path}`,
      lines: readFileSync(join(root, "apps/web/src", path), "utf8").split("\n"),
    }));

/** The calendar's own files, where a date and a weekday are drawn: the only places Sunday's and Saturday's colours are written. */
const DATE_FILES: ReadonlyArray<string> = [
  "apps/web/src/widgets/day-calendar/ui/day-cell.tsx",
  "apps/web/src/widgets/day-calendar/ui/month-grid.tsx",
  /* the day names the holiday it is on in the date line's own colour, and the week's strip paints a Sunday's and a holiday's number */
  "apps/web/src/pages/calendar/ui/day/date-line.tsx",
  "apps/web/src/pages/calendar/ui/day/week-strip.tsx",
  /* the weekday names over the months are the one row of the calendar */
  "apps/web/src/shared/ui/month-tiles.tsx",
];

const DAY_COLOUR =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:text|bg|border|ring|fill|stroke)-(?:holiday|saturday)(?![\w-])/;
const ERROR_COLOUR =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:text|bg|border|ring|fill|stroke)-(?:destructive|error|error-foreground)(?![\w-/])/;

/** Where Sunday's and Saturday's colours are written outside the calendar's date files. */
const dayColourOutsideDates = (root: string): ReadonlyArray<string> =>
  sourcesOf(root).flatMap(({ path, lines }) =>
    DATE_FILES.includes(path)
      ? []
      : lines.flatMap((line, index) => (DAY_COLOUR.test(line) ? [`${path}:${index + 1}`] : [])),
  );

/** The files of a plan's and a routine's row, where red would be the colour of a state. */
const ROWS =
  /^apps\/web\/src\/(entities\/(plan-item|routine)|pages\/(calendar|routines|someday)\/ui\/(plan|routine|someday|row)[\w-]*)/;

/** Red (an error's or a deletion's colour, a holiday's) written in a row of a plan or a routine. */
const redInRows = (root: string): ReadonlyArray<string> =>
  sourcesOf(root).flatMap(({ path, lines }) =>
    !ROWS.test(path)
      ? []
      : lines.flatMap((line, index) =>
          ERROR_COLOUR.test(line) || DAY_COLOUR.test(line) ? [`${path}:${index + 1}`] : [],
        ),
  );

/** The lines a screen (not `shared/ui`) writes the error colour on, with the line that says what it is for. */
const errorColourInScreens = (
  root: string,
): ReadonlyArray<{ readonly at: string; readonly near: string }> =>
  sourcesOf(root).flatMap(({ path, lines }) =>
    path.startsWith("apps/web/src/shared/ui/")
      ? []
      : lines.flatMap((line, index) =>
          ERROR_COLOUR.test(line)
            ? [
                {
                  at: `${path}:${index + 1}`,
                  near: lines.slice(Math.max(0, index - 1), index + 1).join(" "),
                },
              ]
            : [],
        ),
  );

/** What the error colour in a screen is on: an alert or a status line, or the refused tone of a note, or the gallery that shows every variant. */
const FOR_AN_ERROR = /role="(alert|status)"|"refused"|gallery/;

/** Every `variant="destructive"` outside the shared parts: the filled red is the confirmation dialog's only. */
const filledRed = (root: string): ReadonlyArray<string> =>
  sourcesOf(root).flatMap(({ path, lines }) =>
    lines.flatMap((line, index) =>
      /variant="destructive"/.test(line) ? [`${path}:${index + 1}`] : [],
    ),
  );

describe("app.design.08: shape and colour follow their roles on the real tree", () => {
  test("app.design.08: no screen has a corner outside the roles or a palette step", () => {
    expect(found(radiusRoles, ROOT)).toEqual([]);
    expect(found(noPrimitiveColor, ROOT)).toEqual([]);
  });

  test("app.design.08: Sunday's and Saturday's colours are written only in the calendar's date files", () => {
    expect(dayColourOutsideDates(ROOT)).toEqual([]);
  });

  test("app.design.08: no row of a plan or a routine is drawn in red", () => {
    expect(redInRows(ROOT)).toEqual([]);
  });

  test("app.design.08: a screen writes the error colour only on an alert or a status line, and the filled red is the question's alone", () => {
    const outside = errorColourInScreens(ROOT).filter(({ near }) => !FOR_AN_ERROR.test(near));
    // the one note of a field that is refused says so by the tone it is given, on the line that chooses the colour
    expect(outside.map(({ at }) => at)).toEqual([]);
    expect(filledRed(ROOT).map((at) => at.replace(/:\d+$/, ""))).toEqual([
      "apps/web/src/shared/ui/confirm-dialog.tsx",
    ]);
  });
});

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
    expect(dayColourOutsideDates(wrong)).toEqual([
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:1",
    ]);
    expect(redInRows(wrong)).toEqual([
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:1",
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:2",
    ]);
    expect(
      errorColourInScreens(wrong)
        .filter(({ near }) => !FOR_AN_ERROR.test(near))
        .map(({ at }) => at),
    ).toEqual([
      "apps/web/src/entities/plan-item/ui/plan-title.tsx:2",
      "apps/web/src/pages/seeded/ui/note.tsx:1",
    ]);
    expect(filledRed(wrong)).toEqual(["apps/web/src/pages/seeded/ui/note.tsx:2"]);
  });

  test("app.design.09: the same colour in a calendar date file and on an alert line is not reported", () => {
    const right = tree({
      "apps/web/src/widgets/day-calendar/ui/day-cell.tsx":
        'export const A = () => <span className="text-holiday" />;\n',
      "apps/web/src/pages/seeded/ui/note.tsx":
        'export const B = () => <p role="alert" className="text-label text-destructive">안 됐어요</p>;\n',
    });
    expect(dayColourOutsideDates(right)).toEqual([]);
    expect(errorColourInScreens(right).filter(({ near }) => !FOR_AN_ERROR.test(near))).toEqual([]);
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
    { path, line: 5, message: expect.stringContaining("--spacing-margin") },
  ]);
});
