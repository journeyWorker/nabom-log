import { AnimatePresence, motion, useIsPresent } from "motion/react";
import type { ReactNode, Ref } from "react";
import { useReducedMotion } from "./reduced-motion.ts";
import { DURATIONS, EASES } from "./tokens.ts";

/** During a replacement, old rows leave the layout and fade while their replacements take their places. */
export function MotionRows({ children }: { readonly children: ReactNode }) {
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {children}
    </AnimatePresence>
  );
}

/** New and removed rows fade. Neighbors slide to their new places after a removed row leaves layout. */
export function MotionRow({
  children,
  className,
  slides = 0.15,
  moves,
  ref,
  tabIndex,
  data,
}: {
  readonly ref?: Ref<HTMLLIElement> | undefined;
  readonly tabIndex?: number;
  /** The row's own `data-*` attributes. */
  readonly data?: Readonly<Record<`data-${string}`, string | number | undefined>>;
  readonly children: ReactNode;
  readonly className?: string;
  /** The length of the slide in seconds (the day's rows: 180ms when one is added, 250ms when one goes to its new time). */
  readonly slides?: number;
  /** When given, the row slides only on a render where this changed (motion's `layoutDependency`); on any other it stands where the page puts it. */
  readonly moves?: number;
}) {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  return (
    <motion.li
      {...data}
      ref={ref}
      tabIndex={tabIndex}
      inert={!present}
      aria-hidden={!present || undefined}
      initial={{ opacity: 0 }}
      animate={{
        opacity: 1,
        transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
      }}
      layout={reduce ? false : "position"}
      layoutDependency={moves}
      transition={{ layout: { duration: slides, ease: EASES.enter } }}
      exit={{
        opacity: 0,
        overflow: "hidden",
        transition: { duration: DURATIONS.instant, ease: EASES.exit },
      }}
      className={className}
    >
      {children}
    </motion.li>
  );
}
