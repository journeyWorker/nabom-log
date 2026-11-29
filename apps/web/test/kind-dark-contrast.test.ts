import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";

/** The text of the dark paper on the faces of the tiles, from the tokens' own values: 4.5:1 at least (WCAG 2.x). */
const STYLES = new URL("../src/app/styles/", import.meta.url);
const read = (name: string): string => readFileSync(new URL(name, STYLES), "utf8");

/** The declarations of the `.dark` block of a file, or of `:root` when `block` is `:root`. */
const declarations = (css: string, block: string): Map<string, string> => {
  const start = css.indexOf(`${block} {`);
  if (start < 0) throw new Error(`no ${block} block`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start));
  const found = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g))
    if (name !== undefined && value !== undefined) found.set(name, value.trim());
  return found;
};

const palette = declarations(read("palette.css"), ":root");
const dark = new Map([
  ...declarations(read("tokens.css"), ".dark"),
  ...declarations(read("product.css"), ".dark"),
]);

const valueOf = (name: string): string => {
  let value = dark.get(name) ?? palette.get(name);
  for (let depth = 0; value !== undefined && depth < 6; depth += 1) {
    const reference = /^var\((--[a-z0-9-]+)\)$/.exec(value)?.[1];
    if (reference === undefined) return value;
    value = dark.get(reference) ?? palette.get(reference);
  }
  if (value === undefined) throw new Error(`no value for ${name}`);
  return value;
};

/** `oklch(L C h)` to the relative luminance of the sRGB colour it is. */
const luminanceOf = (css: string): number => {
  const parts = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(css);
  if (parts === null) throw new Error(`not an oklch colour: ${css}`);
  const [lightness, chroma, hue] = parts.slice(1).map(Number) as [number, number, number];
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mid = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * mid + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mid - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mid + 1.707614701 * s,
  ].map((channel) => Math.min(1, Math.max(0, channel)));
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
};

const contrast = (a: string, b: string): number => {
  const [light, deep] = [luminanceOf(valueOf(a)), luminanceOf(valueOf(b))].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((deep ?? 0) + 0.05);
};

const KINDS = ["todo", "appointment", "anniversary", "important", "fixed"] as const;

describe("app.design.dark-tiles: the faces of the tiles in the dark theme", () => {
  for (const kind of KINDS) {
    test(`app.design.dark-tiles: a ${kind} card's title, quiet line and ink read at 4.5:1 on its face`, () => {
      const face = `--kind-${kind}-soft`;
      expect(contrast("--foreground", face)).toBeGreaterThanOrEqual(4.5);
      expect(contrast("--muted-foreground", face)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(`--kind-${kind}-ink`, face)).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const kind of KINDS) {
    test(`app.design.dark-tiles: the circle of a ${kind} plan: its drawing reads on its face at 4.5:1, and its ring and the sticker stuck on it read at 3:1 on the paper, the grey tile and the pale block`, () => {
      const face = `--kind-${kind}-soft`;
      expect(contrast(`--kind-${kind}-ink`, face)).toBeGreaterThanOrEqual(4.5);
      // the ring is the circle's edge on the page, on a tile and on the kind's own pale block
      for (const under of ["--background", "--tile", "--card", face])
        expect(contrast(`--kind-${kind}-mark`, under)).toBeGreaterThanOrEqual(3);
      // the green sticker (its white edge and its green) is stuck on the circle's face
      expect(contrast("--sticker-edge", face)).toBeGreaterThanOrEqual(3);
      expect(contrast("--kind-todo-mark", face)).toBeGreaterThanOrEqual(3);
    });
  }

  test("app.design.dark-tiles: the grey tile and the card read at 4.5:1 too", () => {
    for (const face of ["--tile", "--card", "--background"]) {
      expect(contrast("--foreground", face)).toBeGreaterThanOrEqual(4.5);
      expect(contrast("--muted-foreground", face)).toBeGreaterThanOrEqual(4.5);
    }
  });

  for (const at of [1, 2, 3, 4, 5, 6, 7, 8]) {
    test(`app.design.dark-tiles: the tile behind emotion ${at}'s face is its own deep value in the dark, and text reads on it at 4.5:1`, () => {
      const tile = `--emotion-${at}`;
      expect(dark.has(tile)).toBe(true);
      expect(contrast("--foreground", tile)).toBeGreaterThanOrEqual(4.5);
      expect(contrast("--muted-foreground", tile)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
