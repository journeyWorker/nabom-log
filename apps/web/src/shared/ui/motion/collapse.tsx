import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { useReducedMotion } from "./reduced-motion.ts";

/**
 * A strip or card that opens where it is, so what is below slides instead of jumping: it opens in 150ms ease-out and
 * closes in 100ms ease-in (the one place size is animated: an area opening in place). `opens` and `closes` are the
 * lengths in seconds: what a person opens (the time rows of a plan) gives its surroundings room, and gives it back,
 * in the same 200ms (D40). Reduced motion: it just shows.
 */
export function Collapse({
  show,
  opens = 0.15,
  closes = 0.1,
  children,
}: {
  readonly show: boolean;
  readonly opens?: number;
  readonly closes?: number;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="collapse"
          initial={reduce ? false : { height: 0, opacity: 0 }}
          animate={{
            height: "auto",
            opacity: 1,
            transition: { duration: reduce ? 0 : opens, ease: "easeOut" },
          }}
          exit={{
            height: 0,
            opacity: 0,
            transition: { duration: reduce ? 0 : closes, ease: "easeIn" },
          }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
