import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { useReducedMotion } from "./reduced-motion.ts";
import { DURATIONS, EASES } from "./tokens.ts";

/**
 * An area that opens in place: its neighbors get room smoothly, and get it back more quickly. Reduced motion only fades.
 */
export function Collapse({
  show,
  duration = "fast",
  children,
}: {
  readonly show: boolean;
  readonly duration?: "fast" | "base";
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const enter = reduce ? DURATIONS.fast : DURATIONS[duration];
  const leave = reduce || duration === "fast" ? DURATIONS.instant : DURATIONS.fast;
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="collapse"
          initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
          animate={{
            height: "auto",
            opacity: 1,
            transition: { duration: enter, ease: EASES.enter },
          }}
          exit={{
            ...(reduce ? {} : { height: 0 }),
            opacity: 0,
            transition: { duration: leave, ease: EASES.exit },
          }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
