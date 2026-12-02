import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";

/**
 * The tiles of the emotions told apart at 20px, from the tokens' own values (OKLab distance; about 0.02 is a difference
 * a person sees side by side on the paper). 불안함 is a grey violet and 피곤함 a clear blue violet: what tells them apart
 * is how much colour each has (C-20 of the design review of 2026.12.02-7, round 2).
 */
const product = readFileSync(new URL("../src/app/styles/product.css", import.meta.url), "utf8");
const light = product.slice(0, product.indexOf(".dark {"));

const tile = (n: number): readonly [number, number, number] => {
  const found = new RegExp(`--emotion-${n}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`).exec(light);
  if (found === null) throw new Error(`no --emotion-${n}`);
  const [lightness, chroma, hue] = found.slice(1).map(Number) as [number, number, number];
  return [
    lightness,
    chroma * Math.cos((hue * Math.PI) / 180),
    chroma * Math.sin((hue * Math.PI) / 180),
  ];
};

const apart = (one: number, other: number): number => {
  const [l1, a1, b1] = tile(one);
  const [l2, a2, b2] = tile(other);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
};

describe("record.emotions.21: 불안함 is told apart from 피곤함", () => {
  test("record.emotions.21: the tile of 불안함 is a greyer violet than 피곤함's, apart from it and from 무념무상's grey", () => {
    // 피곤함 is the seventh emotion, 무념무상 the thirteenth and 불안함 the fourteenth
    expect(apart(14, 7)).toBeGreaterThan(0.015);
    expect(apart(14, 13)).toBeGreaterThan(0.015);
  });
});
