/**
 * The web's `cn` knows the scales `tokens.css` names (`shared/lib/classes/cn.ts`): a class a component is given replaces the
 * one of the same scale it was drawn with, and a text size is not taken for a colour. The bug it keeps away: the add
 * line kept the field's `shadow-raised` under its `shadow-none` (a box with a shadow round the words), and a
 * `text-caption` before a `text-muted-foreground` was dropped.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vite-plus/test";
import { cn, TOKEN_SCALES } from "~/shared/lib/classes/index.ts";

const sheet = readFileSync(join(import.meta.dirname, "../src/app/styles/tokens.css"), "utf8");

/** Tailwind's own steps of a scale (shadcn's `radius-sm`...`radius-4xl`): the merge knows them already. */
const STEP = /^(xs|sm|md|lg|\d?xl)$/;

/**
 * The names the sheet's `@theme` blocks give under `--<prefix>-` (a theme variable is the only declaration of that
 * form in it), without Tailwind's own steps and the sub-properties (`--text-body--line-height`).
 */
const named = (prefix: string): ReadonlyArray<string> =>
  [...sheet.matchAll(new RegExp(`^\\s*--${prefix}-([a-z0-9-]+?):`, "gm"))]
    .map((match) => match[1] ?? "")
    .filter((name) => !name.includes("--") && !STEP.test(name));

describe("app.design.77: the web's class merge knows the scales of tokens.css", () => {
  test("app.design.77: its lists are the names tokens.css gives, no more and no fewer", () => {
    expect([...TOKEN_SCALES.shadow].sort()).toEqual([...named("shadow")].sort());
    expect([...TOKEN_SCALES.radius].sort()).toEqual([...named("radius")].sort());
    expect([...TOKEN_SCALES.text].sort()).toEqual([...named("text")].sort());
    expect([...TOKEN_SCALES.spacing].sort()).toEqual([...named("spacing")].sort());
    expect([...TOKEN_SCALES.ease].sort()).toEqual([...named("ease")].sort());
    expect([...TOKEN_SCALES.animate].sort()).toEqual([...named("animate")].sort());
    expect([...TOKEN_SCALES.duration].sort()).toEqual([...named("transition-duration")].sort());
  });

  test("app.design.77: a later class of a scale replaces the token before it, and a text size stays beside a text colour", () => {
    for (const name of [...TOKEN_SCALES.shadow, "xl"])
      expect(cn(`shadow-${name}`, "shadow-none")).toBe("shadow-none");
    for (const name of TOKEN_SCALES.radius)
      expect(cn(`rounded-${name}`, "rounded-none")).toBe("rounded-none");
    for (const name of TOKEN_SCALES.text) {
      expect(cn(`text-${name}`, "text-muted-foreground")).toBe(
        `text-${name} text-muted-foreground`,
      );
      expect(cn("text-sm", `text-${name}`)).toBe(`text-${name}`);
    }
    for (const name of TOKEN_SCALES.spacing) {
      expect(cn(`h-${name}`, "h-6")).toBe("h-6");
      expect(cn(`size-${name}`, "size-9")).toBe("size-9");
    }
    for (const name of TOKEN_SCALES.ease) expect(cn(`ease-${name}`, "ease-out")).toBe("ease-out");
    for (const name of TOKEN_SCALES.animate)
      expect(cn(`animate-${name}`, "animate-none")).toBe("animate-none");
    for (const name of TOKEN_SCALES.duration)
      expect(cn(`duration-${name}`, "duration-0")).toBe("duration-0");
  });
});
