import { AnimatePresence, motion, useIsPresent } from "motion/react";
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
  return (
    <AnimatePresence initial={false}>
      {show && <Disclosure duration={duration}>{children}</Disclosure>}
    </AnimatePresence>
  );
}

function Disclosure({
  duration,
  children,
}: {
  readonly duration: "fast" | "base";
  readonly children: ReactNode;
}) {
  const present = useIsPresent();
  const reduce = useReducedMotion();
  const enter = reduce ? DURATIONS.fast : DURATIONS[duration];
  const leave = reduce || duration === "fast" ? DURATIONS.instant : DURATIONS.fast;
  return (
    <motion.div
      inert={!present}
      aria-hidden={!present || undefined}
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
  );
}
