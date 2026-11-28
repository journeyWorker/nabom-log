/**
 * The look of the web's code (docs/design/ds-v2/tokens.md 5, 6 and 11), read as class names in `apps/web/src`:
 *   - no-primitive-color: `shared/ui` and the screens read a role (`bg-primary`), never a palette step (`bg-green-500`,
 *     `var(--green-500)`); a step is written only where a role is defined (the token files);
 *   - radius-roles: a screen's corner is `none`, `full` or a role (`chip`, `control`, `surface`, `group`, `sheet`), not a scale step;
 *   - no-decorative-rotate: a screen turns something only in quarter turns (an icon's direction), never a tilt.
 * A comment is not code: block comments are blanked and `//` tails dropped before a line is read.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ArchRule, Violation } from "./rule.ts";
import { listFiles } from "./source.ts";
import { TOKEN_FILES } from "./rules-tokens.ts";

const SCREEN = /^apps\/web\/src\/(pages|widgets|features|entities|app|routes)\//;
const SHARED_UI = /^apps\/web\/src\/shared\/ui\//;
const isStyled = (path: string): boolean =>
  /\.(tsx?|css)$/.test(path) && !path.endsWith(".gen.ts") && !/\.(test|spec)\./.test(path);

/** The code lines of a file with their numbers; comments are left out. */
const codeLines = (
  root: string,
  path: string,
): ReadonlyArray<{ readonly line: number; readonly text: string }> => {
  let text = "";
  try {
    text = readFileSync(join(root, path), "utf8");
  } catch {
    return [];
  }
  const blanked = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
  return blanked
    .split("\n")
    .map((each, index) => ({ line: index + 1, text: each.replace(/(^|\s)\/\/.*$/, "$1") }));
};

const scan = (
  id: string,
  inScope: (path: string) => boolean,
  problem: (text: string) => string | undefined,
): ArchRule => ({
  id,
  run: (_sources, { root }) =>
    listFiles(root, "apps/web/src", (path) => isStyled(path) && inScope(path)).flatMap((path) =>
      codeLines(root, path).flatMap(({ line, text }): ReadonlyArray<Violation> => {
        const message = problem(text);
        return message === undefined ? [] : [{ rule: id, path, line, message }];
      }),
    ),
});

const PALETTE = "green|acorn|honey|stone|red|amber|blue";
/** Tailwind's own colour names stay out too: a screen has no colour of its own choosing. */
const TAILWIND =
  "slate|gray|zinc|neutral|orange|yellow|lime|emerald|teal|cyan|sky|indigo|violet|purple|fuchsia|pink|rose";
const PRIMITIVE_CLASS = new RegExp(
  `(?<![\\w-])(?:[a-z-]+:)*-?[a-z]+(?:-[a-z]+)?-(?:${PALETTE}|${TAILWIND})-(?:0|[1-9]\\d{1,2})(?![\\w-])`,
);
const PRIMITIVE_VAR = new RegExp(`var\\(--(?:${PALETTE}|white)(?:-\\d+)?\\)`);

export const noPrimitiveColor: ArchRule = scan(
  "no-primitive-color",
  (path) =>
    (SCREEN.test(path) || SHARED_UI.test(path)) &&
    !(TOKEN_FILES as ReadonlyArray<string>).includes(path),
  (text) =>
    PRIMITIVE_CLASS.test(text) || PRIMITIVE_VAR.test(text)
      ? "a palette step (green-500, var(--stone-0)): read a role such as bg-primary or text-muted-foreground"
      : undefined,
);

const ROLE_SIZES: ReadonlyArray<string> = [
  "none",
  "full",
  "chip",
  "control",
  "surface",
  "group",
  "sheet",
];
/** `rounded`, `rounded-md`, `rounded-t-2xl`, `rounded-[6px]`, with any variant prefix; the size is group 2 (empty: bare). */
const ROUNDED =
  /(?<![\w-])((?:[a-z0-9-]+:)*)rounded(?:-(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee))?(?:-(\[[^\]\s]*\]|[a-z0-9]+))?(?![\w[-])/g;

export const radiusRoles: ArchRule = scan(
  "radius-roles",
  (path) => SCREEN.test(path),
  (text) => {
    for (const match of text.matchAll(ROUNDED)) {
      const size = match[2];
      if (size === undefined || !ROLE_SIZES.includes(size))
        return `corner ${size === undefined ? "rounded" : `rounded-${size}`}: a screen uses rounded-none, rounded-full or a role (chip, control, surface, group, sheet)`;
    }
    return undefined;
  },
);

const ROTATE = /(?<![\w-])(?:[a-z0-9-]+:)*-?rotate-(\[[^\]\s]*\]|[a-z0-9]+)(?![\w[-])/g;

/** A quarter turn: `rotate-90`, `-rotate-90`, `rotate-180`, `rotate-270`, `rotate-0`, `rotate-[90deg]`. */
const isQuarterTurn = (amount: string): boolean => {
  const degrees = /^(?:\[(-?\d+(?:\.\d+)?)deg\]|(\d+))$/.exec(amount);
  const value = Number(degrees?.[1] ?? degrees?.[2]);
  return Number.isFinite(value) && value % 90 === 0;
};

export const noDecorativeRotate: ArchRule = scan(
  "no-decorative-rotate",
  (path) => SCREEN.test(path),
  (text) => {
    for (const match of text.matchAll(ROTATE))
      if (!isQuarterTurn(match[1] ?? ""))
        return `${match[0]}: a screen turns only in quarter turns (an icon's direction), it does not tilt`;
    return undefined;
  },
);
