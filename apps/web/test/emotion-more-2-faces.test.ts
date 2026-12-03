import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import { emotionCellFaces, emotionFaces } from "~/shared/brand/index.ts";

const folder = new URL("../src/shared/brand/characters/", import.meta.url);

/** The canvas of a WebP with an alpha channel (a `VP8X` file): its width and height, and whether it has the alpha. */
const canvasOf = (file: string) => {
  const bytes = readFileSync(new URL(file, folder));
  const ascii = (from: number) => bytes.subarray(from, from + 4).toString("latin1");
  return {
    kind: `${ascii(0)} ${ascii(8)} ${ascii(12)}`,
    alpha: ((bytes[20] ?? 0) & 0x10) !== 0,
    width: bytes.readUIntLE(24, 3) + 1,
    height: bytes.readUIntLE(27, 3) + 1,
  };
};

const product = readFileSync(new URL("../src/app/styles/product.css", import.meta.url), "utf8");
const dark = product.indexOf(".dark {");
const THEMES = { light: product.slice(0, dark), dark: product.slice(dark) } as const;

/** A tile token as OKLab, read from the theme's own values. */
const tile = (theme: string, n: number): readonly [number, number, number] => {
  const found = new RegExp(`--emotion-${n}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`).exec(theme);
  if (found === null) throw new Error(`no --emotion-${n}`);
  const [lightness, chroma, hue] = found.slice(1).map(Number) as [number, number, number];
  return [
    lightness,
    chroma * Math.cos((hue * Math.PI) / 180),
    chroma * Math.sin((hue * Math.PI) / 180),
  ];
};

/** The OKLab distance of the closest pair the tiles had before the two (피곤함 and 불안함, D120). */
const CLOSEST = 0.0158;

describe("emotion-more-2 F1: the pictures and the tiles of the two", () => {
  test("record.emotions.24: the two faces are drawn as the fourteen are, in the order of the list, and their tiles are told apart from every other in the light and in the dark", () => {
    expect(emotionFaces).toHaveLength(16);
    expect(emotionCellFaces).toHaveLength(16);
    for (const n of [15, 16]) {
      expect(emotionFaces[n - 1]).toMatch(new RegExp(`emotion-${n}\\.webp`));
      expect(emotionCellFaces[n - 1]).toMatch(new RegExp(`emotion-cell-${n}\\.webp`));
      expect(canvasOf(`emotion-${n}.webp`)).toEqual({
        kind: "RIFF WEBP VP8X",
        alpha: true,
        width: 256,
        height: 256,
      });
      expect(canvasOf(`emotion-cell-${n}.webp`)).toEqual({
        kind: "RIFF WEBP VP8X",
        alpha: true,
        width: 96,
        height: 96,
      });
    }
    for (const [name, theme] of Object.entries(THEMES))
      for (const n of [15, 16])
        for (let other = 1; other <= 16; other += 1) {
          if (other === n) continue;
          const [l1, a1, b1] = tile(theme, n);
          const [l2, a2, b2] = tile(theme, other);
          expect(
            Math.hypot(l1 - l2, a1 - a2, b1 - b2),
            `${name}: --emotion-${n} and --emotion-${other}`,
          ).toBeGreaterThanOrEqual(CLOSEST);
        }
  });
});
