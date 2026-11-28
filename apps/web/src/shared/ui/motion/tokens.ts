/**
 * The springs of the product's own motion (docs/design/ds-v2/tokens.md 9). `motion` takes a spring as numbers, so they
 * live here and not in CSS; the lengths and curves of a component's opening and closing are CSS (`duration-fast`,
 * `ease-enter`... in tokens.css). The values are starting points to tune on a device. Only `pop` overshoots, and only
 * a moment of the top layer (a sticker landing, a check, a celebration) uses it: a header, a sheet and a page do not bounce.
 */
export const SPRINGS = {
  /** coming back from a press */
  press: { type: "spring", stiffness: 600, damping: 35 },
  /** a change of place; a dragged block put down */
  settle: { type: "spring", stiffness: 260, damping: 28 },
  /** a sticker lands, a check, a celebration: it overshoots and comes back */
  pop: { type: "spring", stiffness: 420, damping: 16 },
} as const;
