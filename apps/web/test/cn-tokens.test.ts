/**
 * The web's `cn` knows the scales `tokens.css` names (`shared/lib/classes/cn.ts`): a class a component is given replaces the
 * one of the same scale it was drawn with, and a text size is not taken for a colour. The bug it keeps away: the add
 * line kept the field's `shadow-raised` under its `shadow-none` (a box with a shadow round the words), and a
 * `text-caption` before a `text-muted-foreground` was dropped.
 */
import { describe, expect, test } from "vite-plus/test";
import { cn, TOKEN_SCALES } from "~/shared/lib/classes/index.ts";

describe("app.design.77: the web's class merge knows the scales of tokens.css", () => {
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
