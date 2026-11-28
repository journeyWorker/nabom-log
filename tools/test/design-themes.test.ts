/**
 * Both themes read (brief ds-base F5): body text is 4.5:1 or more and a mark is 3:1 or more on what it stands on, in the
 * light theme and in the dark. `tokenProblems` reads every pair of `rules-tokens.ts` in both themes; here the real
 * token files pass it, the pairs a body of text stands on are asked by name, and a token file made worse fails the
 * arch rule in the theme it fails in (the check of `bun run check:arch`, run on a scratch tree).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { contrastOf, tokenContrast, tokenParity, TOKEN_FILES } from "../arch-check/rules-tokens.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const real = (): ReadonlyArray<string> =>
  TOKEN_FILES.map((path) => readFileSync(join(ROOT, path), "utf8"));

const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-themes-"));
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

/** A scratch tree with the real token files, `from` replaced by `to` in the one at `index` (it must change something). */
const treeWith = (index: number, from: string, to: string): string => {
  const root = mkdtempSync(join(scratchRoot, "tree-"));
  const files = [...real()];
  const before = files[index] ?? "";
  const after = before.replace(from, to);
  expect(after, `${from} is not in the token file`).not.toBe(before);
  files[index] = after;
  for (const [at, path] of TOKEN_FILES.entries()) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), files[at] ?? "");
  }
  return root;
};

/** What the rule says of a tree, as `check:arch` prints it: `<rule>: <message>`. */
const messages = (root: string, rule: typeof tokenContrast): ReadonlyArray<string> =>
  rule.run([], { root }).map((violation) => `${violation.rule}: ${violation.message}`);

/** What a body of text stands on: the page, a card, a muted surface; the main act's own label; green text. */
const BODY: ReadonlyArray<readonly [string, string]> = [
  ["--foreground", "--background"],
  ["--card-foreground", "--card"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--muted"],
  ["--primary-foreground", "--primary"],
  ["--primary-text", "--background"],
  ["--selected-foreground", "--selected"],
  ["--secondary-foreground", "--secondary"],
  ["--destructive", "--background"],
];

/** What is not text and must still be seen: a control's edge, the focus ring, today's mark. */
const MARKS: ReadonlyArray<readonly [string, string]> = [
  ["--input", "--background"],
  ["--ring", "--background"],
  ["--press-edge", "--background"],
  ["--brand", "--background"],
];

describe("app.design.10: both themes read", () => {
  test("app.design.10: every pair of the token files passes in the light theme and in the dark", () => {
    expect(messages(ROOT, tokenContrast)).toEqual([]);
    expect(messages(ROOT, tokenParity)).toEqual([]);
  });

  test("app.design.10: a body of text is 4.5:1 or more and a mark is 3:1 or more, in each theme", () => {
    const files = real();
    for (const theme of ["light", "dark"] as const) {
      for (const [fg, bg] of BODY)
        expect(contrastOf(files, theme, fg, bg), `${theme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(
          4.5,
        );
      for (const [fg, bg] of MARKS)
        expect(contrastOf(files, theme, fg, bg), `${theme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(
          3,
        );
    }
  });

  test("app.design.10: the same role is a different step in the dark theme: the filled green is 400 in both themes, its edge 600, and the green text is 700 in the light and 400 in the dark", () => {
    const [, tokens = ""] = real();
    expect(/:root \{[\s\S]*?--primary: var\(--green-400\)/.test(tokens)).toBe(true);
    expect(/:root \{[\s\S]*?--press-edge: var\(--green-600\)/.test(tokens)).toBe(true);
    expect(/\.dark \{[\s\S]*?--primary: var\(--green-400\)/.test(tokens)).toBe(true);
    expect(/:root \{[\s\S]*?--primary-text: var\(--green-700\)/.test(tokens)).toBe(true);
    expect(/\.dark \{[\s\S]*?--primary-text: var\(--green-400\)/.test(tokens)).toBe(true);
  });
});

describe("app.design.11: a pair under its ratio fails in the theme it fails in", () => {
  test("app.design.11: a muted text made too faint on the dark page fails the dark theme only, naming the pair and its ratio", () => {
    const root = treeWith(
      1,
      "--muted-foreground: var(--stone-400)",
      "--muted-foreground: var(--stone-700)",
    );
    const said = messages(root, tokenContrast);
    expect(
      said.some((message) =>
        /^token-contrast: dark --muted-foreground on --background is \d+\.\d+:1, needs 4\.5:1$/.test(
          message,
        ),
      ),
    ).toBe(true);
    expect(
      said.some((message) => message.includes("light --muted-foreground on --background")),
    ).toBe(false);
  });

  test("app.design.11: a muted text made too faint on the light page fails the light theme only", () => {
    const root = treeWith(
      1,
      "--muted-foreground: var(--stone-600)",
      "--muted-foreground: var(--stone-300)",
    );
    const said = messages(root, tokenContrast);
    expect(
      said.some((message) =>
        message.startsWith("token-contrast: light --muted-foreground on --background"),
      ),
    ).toBe(true);
    expect(
      said.some((message) => message.includes("dark --muted-foreground on --background")),
    ).toBe(false);
  });

  test("app.design.11: the label on the filled green made too faint fails in the theme that has it, and a mark under 3:1 is a failure as well", () => {
    const label = messages(
      treeWith(
        1,
        "--primary-foreground: var(--stone-900)",
        "--primary-foreground: var(--green-400)",
      ),
      tokenContrast,
    );
    expect(
      label.some((message) =>
        message.startsWith("token-contrast: light --primary-foreground on --primary"),
      ),
    ).toBe(true);
    const edge = messages(
      treeWith(1, "--input: var(--stone-500);\n  --ring", "--input: var(--stone-200);\n  --ring"),
      tokenContrast,
    );
    expect(
      edge.some((message) =>
        /^token-contrast: light --input on --background is \d+\.\d+:1, needs 3:1$/.test(message),
      ),
    ).toBe(true);
  });

  test("app.design.11: a role that has a light colour and no dark one fails as parity", () => {
    const root = treeWith(1, /* the dark ring */ "--ring: var(--green-400);\n", "");
    expect(
      messages(root, tokenParity).some((message) => message.startsWith("token-parity: --ring")),
    ).toBe(true);
  });
});
