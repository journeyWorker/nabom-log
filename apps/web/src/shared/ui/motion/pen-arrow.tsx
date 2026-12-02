import { animate, motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { useLayoutEffect } from "react";
import { PEN_ARROW_VARIANTS } from "../art/index.ts";
import { useReducedMotion } from "./reduced-motion.ts";

const SHAFT = 0.42;
const HEAD = 0.075;
const BACK = 0.2;
const SHAFT_EASE = [0.65, 0, 0.35, 1] as const;

/** A stroke with no length is not shown: `pathLength` 0 with a round cap would still draw a dot. */
const shownWhenDrawn = (length: number): number => (length > 0 ? 1 : 0);

const STROKE = {
  fill: "none",
  stroke: "var(--pen)",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function Stroke({ d, length }: { readonly d: string; readonly length: MotionValue<number> }) {
  const opacity = useTransform(length, shownWhenDrawn);
  return <motion.path d={d} {...STROKE} pathLength={length} opacity={opacity} />;
}

/**
 * The postponement arrow, drawn by a pen: the shaft in 420ms, then the two strokes of the head, 75ms each, as one
 * `animate` sequence over the length of each stroke. The variant is picked from the item's id so the arrow is the
 * same crooked arrow every time. Reduced motion draws it finished. `draw` false runs it backwards in 200ms from
 * wherever it is (the postponement was cancelled).
 */
export function PenArrowDraw({
  variant,
  draw,
  width,
  className,
}: {
  readonly variant: 0 | 1 | 2;
  /** True once the destination is chosen; false erases. */
  readonly draw: boolean;
  readonly width: number;
  readonly className?: string;
}) {
  const reduce = useReducedMotion();
  const shape = PEN_ARROW_VARIANTS[variant];
  const start = reduce && draw ? 1 : 0;
  const shaft = useMotionValue(start);
  const headA = useMotionValue(start);
  const headB = useMotionValue(start);

  useLayoutEffect(() => {
    const target = draw ? 1 : 0;
    if (reduce) {
      for (const length of [shaft, headA, headB]) length.set(target);
      return;
    }
    const sequence = draw
      ? animate([
          [shaft, 1, { duration: SHAFT, ease: SHAFT_EASE, at: 0 }],
          [headA, 1, { duration: HEAD, ease: "easeOut", at: SHAFT }],
          [headB, 1, { duration: HEAD, ease: "easeOut", at: SHAFT + HEAD }],
        ])
      : animate([
          [shaft, 0, { duration: BACK, ease: "easeIn", at: 0 }],
          [headA, 0, { duration: BACK, ease: "easeIn", at: 0 }],
          [headB, 0, { duration: BACK, ease: "easeIn", at: 0 }],
        ]);
    return () => sequence.stop();
  }, [draw, reduce, shaft, headA, headB]);

  return (
    <svg
      aria-hidden
      viewBox={shape.viewBox}
      width={width}
      height={(width * 16) / 40}
      className={className}
      overflow="visible"
    >
      <Stroke d={shape.shaft} length={shaft} />
      <Stroke d={shape.headA} length={headA} />
      <Stroke d={shape.headB} length={headB} />
    </svg>
  );
}
