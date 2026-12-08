import { AnimatePresence, motion, useAnimate } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Burst } from "./burst.tsx";
import { SPRINGS } from "./tokens.ts";
import { useReducedMotion } from "./reduced-motion.ts";

/** The fixed tilt of a sticker, from its id: the same item sits at the same angle every time it is drawn. */
export const tiltOf = (id: string): number => {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return (hash % 13) - 6;
};

/** True from the render where `value` changed (not the first render) and false while it stays: what a sticker listens to. */
export const useChanged = <Value,>(value: Value): boolean => {
  const previous = useRef(value);
  const changed = previous.current !== value;
  previous.current = value;
  return changed;
};

/** How far the pieces of a landing sticker fly: out of the sticker (it is 28px, so 14px to its edge) and 12px beyond it. */
const STICKER_REACH = 26;

/** A sticker that is not landing: a plain tilted span, so a month of them costs no animation runtime. */
function RestingSticker({ children, tilt }: { children: ReactNode; tilt: number }) {
  return (
    <span className="inline-flex" style={{ transform: `rotate(${tilt}deg)` }}>
      {children}
    </span>
  );
}

function LandingSticker({
  children,
  tilt,
  burst,
}: {
  children: ReactNode;
  tilt: number;
  burst: boolean;
}) {
  const [scope, play] = useAnimate<HTMLSpanElement>();
  useLayoutEffect(() => {
    /* the drop (spring, one overshoot) from the frame the sticker is drawn in: it is opaque from its first frame, so the
       dotted place it takes the place of (taken away in the same commit) is never an empty frame */
    const controls = play(scope.current, { scale: [1.25, 1], rotate: [-8, tilt] }, SPRINGS.pop);
    return () => controls.stop();
  }, [play, scope, tilt]);
  return (
    <span className="relative inline-flex">
      <span ref={scope} className="inline-flex" style={{ transform: "scale(1.25) rotate(-8deg)" }}>
        {children}
      </span>
      {burst && <Burst pieces={3} reach={STICKER_REACH} />}
    </span>
  );
}

/**
 * A sticker lands on the paper (docs/design/system/motion.md "스티커 붙기"): it drops from a little bigger and tilted,
 * overshoots once and settles, and three pieces of honey and green fly off it (`Burst`, 300ms). The state is already
 * changed when this starts; the motion plays on top of it and never blocks input. `play` is read when the sticker is
 * first drawn: false (or reduced motion) draws it as it is. `burst` is false for a sticker that lands again where it
 * was pressed already (the calendar's cell, on coming back to it): the pieces belong to the press.
 */
export function StickerStick({
  children,
  tilt,
  play,
  burst = true,
}: {
  children: ReactNode;
  tilt: number;
  play: boolean;
  burst?: boolean;
}) {
  const reduce = useReducedMotion();
  const [landing] = useState(play && !reduce);
  return landing ? (
    <LandingSticker tilt={tilt} burst={burst}>
      {children}
    </LandingSticker>
  ) : (
    <RestingSticker tilt={tilt}>{children}</RestingSticker>
  );
}

/** Keeps a sticker on screen while it peels off (done to open): it lifts, turns and fades in 100ms, ease-in. */
export function StickerPresence({ show, children }: { show: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.span
          key="sticker"
          className="inline-flex"
          {...(reduce
            ? {}
            : {
                exit: {
                  rotate: 10,
                  y: -6,
                  opacity: 0,
                  transition: { duration: 0.1, ease: "easeIn" as const },
                },
              })}
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  );
}
