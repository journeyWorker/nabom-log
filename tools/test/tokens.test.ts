import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vite-plus/test";
import {
  blockOf,
  contrast,
  contrastOf,
  parseColor,
  tokenProblems,
  TOKEN_FILES,
} from "../arch-check/rules-tokens.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const real = (): ReadonlyArray<string> =>
  TOKEN_FILES.map((path) => readFileSync(join(ROOT, path), "utf8"));

/** The real files with `from` replaced by `to` in the one at `index` (the replacement must change something). */
const edited = (index: number, from: string | RegExp, to: string): ReadonlyArray<string> => {
  const files = [...real()];
  const before = files[index] ?? "";
  const after = before.replace(from, to);
  expect(after).not.toBe(before);
  files[index] = after;
  return files;
};

describe("the design tokens", () => {
  test("the real palette, roles and product tokens pass every rule", () => {
    expect(tokenProblems(real())).toEqual([]);
  });

  test("a name missing from .dark is caught", () => {
    const broken = edited(1, /(\.dark \{[\s\S]*?)\n\s*--ring:[^;]+;/, "$1");
    expect(
      tokenProblems(broken).some((problem) => problem.startsWith("token-parity: --ring")),
    ).toBe(true);
  });

  test("a text pair under 4.5:1 is caught in the theme it fails in", () => {
    const broken = edited(
      1,
      "--muted-foreground: var(--stone-600)",
      "--muted-foreground: var(--stone-300)",
    );
    expect(
      tokenProblems(broken).some((problem) =>
        problem.includes("light --muted-foreground on --background"),
      ),
    ).toBe(true);
  });

  test("a role that points at a palette step is read through it", () => {
    const [palette = "", tokens = ""] = real();
    expect(contrastOf([palette, tokens, ""], "light", "--press-edge", "--background")).toBeCloseTo(
      4.78,
      1,
    );
  });

  test("a step whose lightness is not below the step before it is caught", () => {
    const broken = edited(
      0,
      "--green-300: oklch(0.83 0.135 138)",
      "--green-300: oklch(0.95 0.135 138)",
    );
    expect(
      tokenProblems(broken).some((problem) =>
        problem.startsWith("token-scale: --green-300 (L 0.95) is not darker than --green-200"),
      ),
    ).toBe(true);
  });

  test("a colour outside sRGB is caught", () => {
    const broken = edited(0, "--red-500: oklch(0.64 0.205 26)", "--red-500: oklch(0.64 0.4 26)");
    expect(
      tokenProblems(broken).some((problem) =>
        problem.startsWith("token-scale: --red-500 is outside sRGB"),
      ),
    ).toBe(true);
  });

  test("a step that is missing is caught", () => {
    const broken = edited(0, /\n\s*--blue-700:[^;]+;/, "");
    expect(tokenProblems(broken)).toContain("token-scale: --blue-700 is missing");
  });

  test("a holiday number on a selected surface is under 4.5:1", () => {
    const problems = tokenProblems(real(), [["--holiday", "--selected", 4.5]]);
    expect(problems.some((problem) => problem.includes("light --holiday on --selected"))).toBe(
      true,
    );
  });

  test("the pairs of tokens.md 5 read the printed numbers", () => {
    const files = real();
    const expected: ReadonlyArray<readonly ["light" | "dark", string, string, number]> = [
      ["light", "--foreground", "--background", 15.35],
      ["dark", "--foreground", "--background", 16.7],
      ["light", "--primary-foreground", "--primary", 7.62],
      ["dark", "--primary-foreground", "--primary", 7.81],
      ["light", "--primary-text", "--muted", 5.61],
      ["light", "--selected-foreground", "--selected", 9.9],
      ["dark", "--secondary-foreground", "--secondary", 8.37],
      ["light", "--warning-foreground", "--warning", 9.79],
      ["light", "--holiday", "--background", 6.58],
      ["dark", "--saturday", "--background", 7.78],
      ["light", "--brand", "--background", 3.02],
      ["light", "--input", "--background", 3.79],
    ];
    for (const [theme, fg, bg, ratio] of expected)
      expect(contrastOf(files, theme, fg, bg), `${theme} ${fg} on ${bg}`).toBeCloseTo(ratio, 1);
  });

  test("black on white is 21:1 and a block reads back", () => {
    const black = parseColor("oklch(0 0 0)");
    const white = parseColor("oklch(1 0 0)");
    expect(contrast(black?.rgb ?? [0, 0, 0], white?.rgb ?? [1, 1, 1])).toBeGreaterThan(20.9);
    expect(blockOf(":root {\n  --a: 1;\n}\n.dark {\n  --b: 2;\n}\n", ".dark").get("--b")).toBe("2");
  });
});
