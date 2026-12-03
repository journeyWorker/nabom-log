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

describe("emotion-more F1: the pictures of the six", () => {
  test("record.emotions.04: the six faces are drawn the way the eight are: a 256px round face with clear corners and a 96px head for a cell, in the order of the list", () => {
    // the two of #81 follow them (record.emotions.24)
    expect(emotionFaces).toHaveLength(16);
    expect(emotionCellFaces).toHaveLength(16);
    for (let n = 1; n <= 14; n += 1) {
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
  });
});
