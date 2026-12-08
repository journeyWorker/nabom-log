import { createCn } from "cn/config";

/**
 * The names `tokens.css` gives to the scales of Tailwind (`@theme static`): a class made of one of them is a class of
 * that scale, so a later class of the same scale replaces it. The merge of the `cn` package knows Tailwind's own
 * steps only; told nothing, it keeps `shadow-raised` beside a `shadow-none` that comes after it (both are drawn and
 * the style sheet's order decides) and takes `text-caption` for a colour, which a `text-muted-foreground` after it
 * then removes. `test/cn-tokens.test.ts` holds these lists to the style sheet.
 */
export const TOKEN_SCALES = {
  shadow: ["raised", "overlay", "modal", "float"],
  radius: ["chip", "control", "surface", "group", "sheet"],
  text: ["caption", "label", "body", "subtitle", "title", "display"],
  spacing: [
    "target",
    "target-large",
    "target-primary",
    "sticker",
    "mark",
    "sticker-cell",
    "face-cell",
    "row",
    "hour",
    "margin",
    "appbar",
    "tabbar",
    "head-room",
    "tabbar-inset",
    "tabbar-max",
    "rail",
    "seam",
    "group",
    "formtop",
    "footbar",
  ],
  ease: ["enter", "exit"],
  animate: ["shimmer", "ripple"],
  duration: ["instant", "fast", "base", "slow", "moment"],
} as const;

/**
 * Joins class names and resolves their conflicts, as shadcn's `cn` does, with the product's scales known: the one
 * `cn` of the web (`components.json` `aliases.utils`), so a class given to a component replaces the one of the same
 * scale it was drawn with.
 */
export const cn = createCn({
  extend: {
    theme: {
      shadow: [...TOKEN_SCALES.shadow],
      radius: [...TOKEN_SCALES.radius],
      text: [...TOKEN_SCALES.text],
      spacing: [...TOKEN_SCALES.spacing],
      ease: [...TOKEN_SCALES.ease],
      animate: [...TOKEN_SCALES.animate],
    },
    classGroups: { duration: [{ duration: [...TOKEN_SCALES.duration] }] },
  },
});
