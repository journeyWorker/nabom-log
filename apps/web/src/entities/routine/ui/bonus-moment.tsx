import { DURATIONS, EASES, ImageFade } from "~/shared/ui/motion/index.ts";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { useLayoutEffect } from "react";
import { characters } from "~/shared/brand/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** How long 똥구리 stays after the acorn is stuck. */
export const MOMENT_MS = 1600;

function Visit() {
  const reduce = useReducedMotion();
  const [scope, play] = useAnimate<HTMLDivElement>();
  useLayoutEffect(() => {
    if (reduce) return;
    /* one sequence: it pops in beside the acorn (150ms ease-out), then waves once (400ms, the celebration's one) */
    const controls = play([
      [
        scope.current,
        { opacity: [0, 1], y: [8, 0], scale: [0.8, 1] },
        { duration: 0.15, ease: "easeOut" },
      ],
      [scope.current, { rotate: [0, -8, 8, -8, 0] }, { duration: 0.4, ease: "easeOut" }],
    ]);
    return () => controls.stop();
  }, [play, scope, reduce]);
  return (
    <motion.div
      ref={scope}
      aria-hidden
      initial={reduce ? { opacity: 0 } : false}
      animate={
        reduce
          ? { opacity: 1, transition: { duration: DURATIONS.fast, ease: EASES.enter } }
          : undefined
      }
      style={reduce ? undefined : { opacity: 0 }}
      exit={{
        opacity: 0,
        ...(reduce ? {} : { y: 4 }),
        transition: { duration: DURATIONS.instant, ease: EASES.exit },
      }}
      className="pointer-events-none absolute -top-5 right-16 origin-bottom"
    >
      <ImageFade src={characters.ttongguri.wave} alt="" className="h-14 w-auto" />
    </motion.div>
  );
}

/**
 * 똥구리 beside the acorn that was just stuck (D12: the moment a bonus sticker is stuck, and nowhere else). It waves
 * once and leaves; with reduced motion the picture alone shows and goes. There is no word with it. Put it in a
 * `relative` row, `show` true for `MOMENT_MS`.
 */
export function BonusMoment({ show }: { readonly show: boolean }) {
  return <AnimatePresence>{show && <Visit key="moment" />}</AnimatePresence>;
}
