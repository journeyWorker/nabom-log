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

/**
 * The lengths (seconds) that script takes as numbers (`motion`, and Web Animations, which the compositor plays), and the
 * curves below, which are `--transition-duration-*` and `--ease-*` of `app/styles/tokens.css` (a test holds the two
 * together). `arrive` is script's only: how long a row that was put on the day stays lit (`useFollowPlaced`), a length to
 * be read and not a transition.
 */
export const DURATIONS = { instant: 0.1, fast: 0.15, base: 0.2, arrive: 1.6 } as const;
export const EASES = { enter: [0.2, 0, 0, 1], exit: [0.4, 0, 1, 1] } as const;
/** The curves as Web Animations take them. */
export const EASING = {
  enter: `cubic-bezier(${EASES.enter.join(", ")})`,
  exit: `cubic-bezier(${EASES.exit.join(", ")})`,
} as const;
