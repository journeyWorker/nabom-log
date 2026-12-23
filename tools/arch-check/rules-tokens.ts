/**
 * The design tokens of the web, read without a browser (docs/design/ds-v2/tokens.md). Colour values live in three
 * files: `palette.css` (the raw steps), `tokens.css` (the roles, which are references into the palette) and `product.css`
 * (the product's own surfaces). Four rules:
 *   - token-parity: `:root` and `.dark` of `tokens.css` and of `product.css` hold the same names, so no theme lacks a
 *     role (`palette.css` has no theme and is not looked at);
 *   - token-contrast: the text and mark pairs of tokens.md 5 reach WCAG 2.2 contrast in both themes (text 4.5:1, marks
 *     3:1); a `var(--green-600)` is resolved through the palette first, a translucent surface is composited over the page;
 *   - token-scale: every colour of the palette has all its steps, its lightness falls from step to step, and it fits in sRGB;
 *   - no-raw-color: no oklch, hex, rgb or hsl value outside those three files (components read names).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "./source.ts";
import type { ArchRule, Violation } from "./rule.ts";

export const TOKEN_FILES = [
  "apps/web/src/app/styles/palette.css",
  "apps/web/src/app/styles/tokens.css",
  "apps/web/src/app/styles/product.css",
] as const;

type Rgb = readonly [number, number, number];
export type Theme = ReadonlyMap<string, string>;
type Pair = readonly [string, string, number];

/** `--name: value;` pairs inside the first block that starts with `selector`. */
export const blockOf = (css: string, selector: string): Theme => {
  const start = css.search(new RegExp(`^${selector.replace(".", "\\.")}\\s*\\{`, "m"));
  if (start === -1) return new Map();
  const open = css.indexOf("{", start);
  const close = css.indexOf("\n}", open);
  const body = css.slice(open + 1, close === -1 ? undefined : close);
  const found = new Map<string, string>();
  for (const match of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) found.set(name, value.trim());
  }
  return found;
};

const OKLCH = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+%?))?\s*\)$/;

/** Linear sRGB of an oklch colour, not clamped: a channel outside 0..1 is a colour the screen cannot show. */
const toLinearRaw = (lightness: number, chroma: number, hue: number): Rgb => {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** A colour as linear sRGB and its alpha; `undefined` when the value is not an oklch colour. */
export const parseColor = (value: string): { rgb: Rgb; alpha: number } | undefined => {
  const match = OKLCH.exec(value);
  if (match === null) return undefined;
  const alphaText = match[4];
  const alpha =
    alphaText === undefined
      ? 1
      : alphaText.endsWith("%")
        ? Number(alphaText.slice(0, -1)) / 100
        : Number(alphaText);
  const [red, green, blue] = toLinearRaw(Number(match[1]), Number(match[2]), Number(match[3]));
  return { rgb: [clamp(red), clamp(green), clamp(blue)], alpha };
};

/** `top` at `alpha` over `under` (a plain blend in linear light, which is what the contrast formula reads). */
const over = (top: Rgb, alpha: number, under: Rgb): Rgb => [
  top[0] * alpha + under[0] * (1 - alpha),
  top[1] * alpha + under[1] * (1 - alpha),
  top[2] * alpha + under[2] * (1 - alpha),
];

const luminance = (rgb: Rgb): number => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];

export const contrast = (a: Rgb, b: Rgb): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
};

const CATEGORIES = ["todo", "appointment", "anniversary", "important", "fixed"] as const;

/** Text pairs (foreground, surface, ratio) and marks (3:1), the table of docs/design/visual-v4/01-tokens-delta.md 2.3. */
const TEXT_PAIRS: ReadonlyArray<Pair> = [
  ["--foreground", "--background", 4.5],
  ["--foreground", "--card", 4.5],
  ["--foreground", "--tile", 4.5],
  ["--muted-foreground", "--background", 4.5],
  ["--muted-foreground", "--muted", 4.5],
  ["--muted-foreground", "--accent", 4.5],
  ["--primary-foreground", "--primary", 4.5],
  ["--primary-text", "--background", 4.5],
  ["--primary-text", "--card", 4.5],
  ["--primary-text", "--muted", 4.5],
  ["--foreground", "--selected", 4.5],
  ["--selected-foreground", "--selected", 4.5],
  ["--secondary-foreground", "--secondary", 4.5],
  ["--success-foreground", "--success", 4.5],
  // `올렸어요` in words on the page, on a card and on its pressed face
  ["--success-foreground", "--background", 4.5],
  ["--success-foreground", "--card", 4.5],
  ["--success-foreground", "--accent", 4.5],
  ["--warning-foreground", "--warning", 4.5],
  ["--error-foreground", "--error", 4.5],
  ["--notice-foreground", "--notice", 4.5],
  ["--highlight-foreground", "--highlight", 4.5],
  ["--destructive", "--background", 4.5],
  // an error said in words on a card and on its pressed face
  ["--destructive", "--card", 4.5],
  ["--destructive", "--accent", 4.5],
  // the text of the destructive button is `text-background`
  ["--background", "--destructive", 4.5],
  ["--holiday", "--background", 4.5],
  ["--holiday", "--card", 4.5],
  ["--holiday", "--muted", 4.5],
  ["--saturday", "--background", 4.5],
  ["--saturday", "--muted", 4.5],
  ["--pen", "--background", 4.5],
];

const LIGHT_ONLY_PAIRS: ReadonlyArray<Pair> = CATEGORIES.flatMap(
  (category): ReadonlyArray<Pair> => [
    ["--foreground", `--kind-${category}-soft`, 4.5],
    ["--muted-foreground", `--kind-${category}-soft`, 4.5],
    [`--kind-${category}-ink`, `--kind-${category}-soft`, 4.5],
    [`--kind-${category}-ink`, "--card", 3],
  ],
);

const DARK_ONLY_PAIRS: ReadonlyArray<Pair> = [
  ["--muted-foreground", "--tile", 4.5],
  ["--muted-foreground", "--card", 4.5],
  ...CATEGORIES.flatMap((category): ReadonlyArray<Pair> => {
    const face = `--kind-${category}-soft`;
    const mark = `--kind-${category}-mark`;
    return [
      ["--foreground", face, 4.5],
      ["--muted-foreground", face, 4.5],
      [`--kind-${category}-ink`, face, 4.5],
      ...["--background", "--tile", "--card", face].map((surface): Pair => [mark, surface, 3]),
      ["--sticker-edge", face, 3],
      ["--kind-todo-mark", face, 3],
    ];
  }),
  ...Array.from({ length: 8 }, (_, index): ReadonlyArray<Pair> => {
    const face = `--emotion-${index + 1}`;
    return [
      ["--foreground", face, 4.5],
      ["--muted-foreground", face, 4.5],
    ];
  }).flat(),
];

/** Marks and edges (WCAG 1.4.11): a control's edge, a focus ring, today, the edge of a main act. They need 3:1. */
const MARK_PAIRS: ReadonlyArray<Pair> = [
  ["--brand", "--background", 3],
  ["--now", "--background", 3],
  ["--input", "--background", 3],
  ["--input", "--card", 3],
  ["--control-outline", "--tile", 3],
  ["--control-outline", "--card", 3],
  ["--ring", "--background", 3],
  ["--ring", "--tile", 3],
  ["--primary-mark", "--background", 3],
  ["--warning-mark", "--warning", 3],
];

const merged = (files: ReadonlyArray<string>, selector: string): Map<string, string> => {
  const all = new Map<string, string>();
  for (const css of files) for (const [name, value] of blockOf(css, selector)) all.set(name, value);
  return all;
};

const REFERENCE = /^var\(\s*(--[a-z0-9-]+)\s*\)$/;

/** The colour a name stands for: a value, or a `var(--x)` followed through the theme and then the palette. */
const colorOf = (
  name: string,
  theme: Theme,
  palette: Theme,
): { rgb: Rgb; alpha: number } | undefined => {
  let value = theme.get(name) ?? palette.get(name);
  for (let hop = 0; hop < 8 && value !== undefined; hop += 1) {
    const reference = REFERENCE.exec(value);
    if (reference === null) return parseColor(value);
    const next: string = reference[1] ?? "";
    value = theme.get(next) ?? palette.get(next);
  }
  return undefined;
};

export const COLORS = ["green", "acorn", "honey", "stone", "red", "amber", "blue"] as const;
export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

/** A channel may sit this far outside 0..1 (rounding in the table of values) and still be inside sRGB. */
const GAMUT_SLACK = 0.002;

/** The palette's own problems: each colour has all its steps, steps get darker one by one, and all are inside sRGB. */
const scaleProblems = (palette: Theme): ReadonlyArray<string> => {
  const problems: string[] = [];
  for (const color of COLORS) {
    const steps = color === "stone" ? [0, ...STEPS] : STEPS;
    let previous: { readonly name: string; readonly lightness: number } | undefined;
    for (const step of steps) {
      const name = `--${color}-${step}`;
      const value = palette.get(name);
      const match = value === undefined ? null : OKLCH.exec(value);
      if (value === undefined || match === null) {
        problems.push(
          `token-scale: ${name} is ${value === undefined ? "missing" : `not an oklch colour (${value})`}`,
        );
        continue;
      }
      const lightness = Number(match[1]);
      if (previous !== undefined && lightness >= previous.lightness)
        problems.push(
          `token-scale: ${name} (L ${lightness}) is not darker than ${previous.name} (L ${previous.lightness})`,
        );
      previous = { name, lightness };
      const channels = toLinearRaw(lightness, Number(match[2]), Number(match[3]));
      if (channels.some((channel) => channel < -GAMUT_SLACK || channel > 1 + GAMUT_SLACK))
        problems.push(`token-scale: ${name} is outside sRGB (${value})`);
    }
  }
  return problems;
};

/**
 * Problems of the token files, as plain sentences. `files` is the text of `palette.css`, `tokens.css` and
 * `product.css`; `extraPairs` adds pairs to read in both themes (a test puts a forbidden pair there).
 */
export const tokenProblems = (
  files: ReadonlyArray<string>,
  extraPairs: ReadonlyArray<Pair> = [],
): ReadonlyArray<string> => {
  const [paletteCss = "", ...roleFiles] = files;
  const palette = blockOf(paletteCss, ":root");
  const problems: string[] = [...scaleProblems(palette)];
  for (const [index, css] of roleFiles.entries()) {
    const light = blockOf(css, ":root");
    const dark = blockOf(css, ".dark");
    for (const name of light.keys())
      if (!dark.has(name))
        problems.push(`token-parity: ${name} is in :root and not in .dark (file ${index + 2})`);
    for (const name of dark.keys())
      if (!light.has(name))
        problems.push(`token-parity: ${name} is in .dark and not in :root (file ${index + 2})`);
  }
  const lightValues = merged(roleFiles, ":root");
  for (const [theme, values] of [
    ["light", lightValues],
    ["dark", new Map([...lightValues, ...merged(roleFiles, ".dark")])],
  ] as const) {
    const color = (name: string): { rgb: Rgb; alpha: number } | undefined =>
      colorOf(name, values, palette);
    const page = color("--background");
    if (page === undefined) {
      problems.push(`token-contrast: ${theme} has no readable --background`);
      continue;
    }
    for (const [fg, bg, ratio] of [
      ...TEXT_PAIRS,
      ...MARK_PAIRS,
      ...(theme === "light" ? LIGHT_ONLY_PAIRS : DARK_ONLY_PAIRS),
      ...extraPairs,
    ]) {
      const front = color(fg);
      const back = color(bg);
      if (front === undefined || back === undefined) {
        problems.push(`token-contrast: ${theme} ${fg} on ${bg} cannot be read`);
        continue;
      }
      const under = over(back.rgb, back.alpha, page.rgb);
      const seen = contrast(over(front.rgb, front.alpha, under), under);
      if (seen < ratio)
        problems.push(
          `token-contrast: ${theme} ${fg} on ${bg} is ${seen.toFixed(2)}:1, needs ${ratio}:1`,
        );
    }
  }
  return problems;
};

/** The contrast ratio of two names in one theme of the real files: what the table of tokens.md 5 prints. */
export const contrastOf = (
  files: ReadonlyArray<string>,
  theme: "light" | "dark",
  fg: string,
  bg: string,
): number | undefined => {
  const [paletteCss = "", ...roleFiles] = files;
  const palette = blockOf(paletteCss, ":root");
  const light = merged(roleFiles, ":root");
  const values = theme === "light" ? light : new Map([...light, ...merged(roleFiles, ".dark")]);
  const page = colorOf("--background", values, palette);
  const front = colorOf(fg, values, palette);
  const back = colorOf(bg, values, palette);
  if (page === undefined || front === undefined || back === undefined) return undefined;
  const under = over(back.rgb, back.alpha, page.rgb);
  return contrast(over(front.rgb, front.alpha, under), under);
};

const readOr = (root: string, path: string): string | undefined => {
  try {
    return readFileSync(join(root, path), "utf8");
  } catch {
    return undefined;
  }
};

const rulesOf =
  (id: string, file: (typeof TOKEN_FILES)[number]): ArchRule["run"] =>
  (_sources, { root }) => {
    const files = TOKEN_FILES.map((path) => readOr(root, path));
    if (files.some((text) => text === undefined)) return [];
    return tokenProblems(files as ReadonlyArray<string>)
      .filter((problem) => problem.startsWith(`${id}:`))
      .map((problem): Violation => ({
        rule: id,
        path: file,
        line: 0,
        message: problem.slice(id.length + 2),
      }));
  };

export const tokenParity: ArchRule = {
  id: "token-parity",
  run: rulesOf("token-parity", TOKEN_FILES[1]),
};
export const tokenContrast: ArchRule = {
  id: "token-contrast",
  run: rulesOf("token-contrast", TOKEN_FILES[1]),
};
export const tokenScale: ArchRule = {
  id: "token-scale",
  run: rulesOf("token-scale", TOKEN_FILES[0]),
};

const RAW_COLOR = /oklch\(|#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

/** No colour value outside the three token files: a component reads a name. A comment is not a value. */
export const noRawColor: ArchRule = {
  id: "no-raw-color",
  run: (_sources, { root }) =>
    listFiles(
      root,
      "apps/web/src",
      (path) => /\.(tsx?|css)$/.test(path) && !path.endsWith(".gen.ts"),
    )
      .filter((path) => !(TOKEN_FILES as ReadonlyArray<string>).includes(path))
      .flatMap((path) => {
        const text = readOr(root, path) ?? "";
        const code = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
        return code.split("\n").flatMap((line, index): ReadonlyArray<Violation> => {
          const bare = line.replace(/\/\/.*$/, "");
          return RAW_COLOR.test(bare)
            ? [
                {
                  rule: "no-raw-color",
                  path,
                  line: index + 1,
                  message: "a colour value outside the token files: read a token name",
                },
              ]
            : [];
        });
      }),
};
