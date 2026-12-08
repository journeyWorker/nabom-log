import { describe, expect, test } from "vite-plus/test";
import {
  blockOf,
  contrast,
  contrastOf,
  parseColor,
  tokenProblems,
} from "../arch-check/rules-tokens.ts";

import { TOKEN_FIXTURE } from "./token-fixture.ts";

/** Change one value in the synthetic CSS fixture. */
const edited = (index: number, from: string | RegExp, to: string): ReadonlyArray<string> => {
  const files: Array<string> = [...TOKEN_FIXTURE];
  const before = files[index] ?? "";
  const after = before.replace(from, to);
  expect(after).not.toBe(before);
  files[index] = after;
  return files;
};

describe("the design tokens", () => {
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
    const [palette, tokens] = TOKEN_FIXTURE;
    expect(
      contrastOf([palette, tokens, ""], "light", "--primary-text", "--background"),
    ).toBeCloseTo(21, 1);
  });

  test("a step whose lightness is not below the step before it is caught", () => {
    const broken = edited(0, "--green-300: oklch(0.83 0 0)", "--green-300: oklch(0.95 0 0)");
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
    const problems = tokenProblems(TOKEN_FIXTURE, [["--holiday", "--selected", 4.5]]);
    expect(problems.some((problem) => problem.includes("light --holiday on --selected"))).toBe(
      true,
    );
  });

  test("black on white is 21:1 and a block reads back", () => {
    const black = parseColor("oklch(0 0 0)");
    const white = parseColor("oklch(1 0 0)");
    expect(contrast(black?.rgb ?? [0, 0, 0], white?.rgb ?? [1, 1, 1])).toBeGreaterThan(20.9);
    expect(blockOf(":root {\n  --a: 1;\n}\n.dark {\n  --b: 2;\n}\n", ".dark").get("--b")).toBe("2");
  });
});
