import { expect, test } from "vite-plus/test";
import { compareVividTokens } from "../arch-check/compare-vivid-tokens.ts";

const token = (property: string) => ({
  $value: 1,
  $extensions: { "io.github.journeyworker.vivid-ui": { property } },
});

const ledger = {
  light: { card: token("--card") },
  dark: { card: token("--card") },
  layout: {
    margin: { compact: token("--space-margin"), regular: token("--space-margin") },
    gutter: { compact: { $value: 1 } },
  },
  motion: { ease: { in: token("--ease-in") } },
};

test("compares nested CSS properties and keeps unmapped or unimplemented mode paths visible", () => {
  const css = `:root {
  --card: var(--paper);
  --primary-text: var(--ink);
}
@theme inline {
  --color-card: var(--card);
  --spacing-margin: var(--space-margin);
}
@theme static {
  --space-margin: 16px;
  /* --ease-in: linear; */
}`;
  expect(compareVividTokens(ledger, css)).toEqual({
    cssVariables: {
      matched: ["--card", "--space-margin"],
      nabomOnly: ["--primary-text"],
      vividOnly: ["--ease-in"],
    },
    vividPaths: {
      matched: ["layout.margin.compact", "layout.margin.regular", "light.card"],
      vividOnly: ["dark.card", "layout.gutter.compact", "motion.ease.in"],
    },
  });
});
