/**
 * Contrast and theme parity diagnostics from `bun run check:arch`, run on mutated scratch trees.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { tokenContrast, tokenParity, TOKEN_FILES } from "../arch-check/rules-tokens.ts";

import { TOKEN_FIXTURE } from "./token-fixture.ts";

const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-themes-"));
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

/** A scratch tree with one synthetic token declaration changed. */
const treeWith = (index: number, from: string, to: string): string => {
  const root = mkdtempSync(join(scratchRoot, "tree-"));
  const files: Array<string> = [...TOKEN_FIXTURE];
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
