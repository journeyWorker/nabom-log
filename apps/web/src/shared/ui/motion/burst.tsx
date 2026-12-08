import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useReducedMotion } from "./reduced-motion.ts";
import { DURATIONS, EASES } from "./tokens.ts";

/** How long a piece flies: one length of the product's moments (`--transition-duration-slow`, 300ms). */
const FLY_SECONDS = 0.3;

/** Gone from the page this long after it began whatever the pieces did: nothing of a burst is left behind (1.2s at most). */
const GONE_MS = 1200;

/** The two colours of the moment: the honey of `highlight`, then the green of `brand`, by turns. */
const PIECES = ["bg-highlight", "bg-brand"] as const;

/**
 * A burst: pieces of honey and green fly out from one point and fade in 300ms (docs/design/system/motion.md "터짐").
 * It is the small moment of a sticker landing (`pieces` 3, `reach` 26: 12px beyond the edge of the 28px sticker) and, with the 12 pieces of the default, the
 * larger moments a change brings (a whole day done; those are not made here). It plays when it is drawn, draws over
 * what is under it and takes no press (`pointer-events-none`), and it is taken off the page when it is done. A reader
 * is told nothing (it is `aria-hidden`: it is a flourish and no state), and with reduced motion nothing is drawn.
 * Put it in a `relative` box, over the point the pieces come from.
 */
export function Burst({
  pieces = 12,
  reach = 28,
}: {
  /** How many pieces: 12 for a moment, 3 for the sticker that lands. */
  readonly pieces?: number;
  /** How far, in px, a piece flies from the centre. */
  readonly reach?: number;
}) {
  const reduce = useReducedMotion();
  const [over, setOver] = useState(false);
  /* a piece whose animation never ended (a tab in the background) must not stay */
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(true), GONE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (over) return null;
  return (
    <span
      aria-hidden
      data-slot="burst"
      className="pointer-events-none absolute inset-0 z-10 grid place-items-center overflow-visible"
    >
      {Array.from({ length: reduce ? 1 : pieces }, (_, index) => {
        /* spread round the circle, the first straight up; every other piece flies a little less far, so they are apart */
        const angle = (index / pieces) * 2 * Math.PI - Math.PI / 2;
        const far = reach * (index % 2 === 0 ? 1 : 0.7);
        return (
          <motion.span
            key={index}
            initial={reduce ? { opacity: 0 } : { x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={
              reduce
                ? { opacity: [0, 1, 0] }
                : {
                    x: Math.cos(angle) * far,
                    y: Math.sin(angle) * far,
                    opacity: [1, 1, 0],
                    scale: 0.5,
                  }
            }
            transition={
              reduce
                ? { duration: DURATIONS.fast + DURATIONS.instant, ease: EASES.enter }
                : {
                    duration: FLY_SECONDS,
                    ease: "easeOut",
                    opacity: { duration: FLY_SECONDS, times: [0, 0.6, 1] },
                  }
            }
            {...(reduce || index === pieces - 1
              ? { onAnimationComplete: () => setOver(true) }
              : {})}
            className={`col-start-1 row-start-1 size-1.5 rounded-full ${PIECES[index % PIECES.length]}`}
          />
        );
      })}
    </span>
  );
}
