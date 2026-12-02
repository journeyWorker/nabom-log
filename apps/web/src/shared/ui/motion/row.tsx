import { AnimatePresence, motion } from "motion/react";
import { Children, isValidElement, useState, type ReactNode } from "react";
import { useReducedMotion } from "./reduced-motion.ts";

const keysOf = (children: ReactNode): ReadonlyArray<string> =>
  Children.toArray(children).flatMap((child) =>
    isValidElement(child) && child.key !== null ? [child.key] : [],
  );

/**
 * The rows of a list that moves (`MotionRow`s): one that leaves folds shut where it was while the others stay. When
 * every row is replaced at once (the list read again came back under other ids, or the copy the device kept gave way
 * to the server's) there is nothing of the old list left to fold: it is swapped for the new one in the same frame, so
 * the two are never on the page together.
 */
export function MotionRows({ children }: { readonly children: ReactNode }) {
  const keys = keysOf(children);
  const [shown, setShown] = useState({ keys, generation: 0 });
  if (shown.keys.join("\n") !== keys.join("\n")) {
    const replaced =
      shown.keys.length > 0 && keys.length > 0 && !keys.some((key) => shown.keys.includes(key));
    setShown({ keys, generation: shown.generation + (replaced ? 1 : 0) });
  }
  return (
    <AnimatePresence initial={false} key={shown.generation}>
      {children}
    </AnimatePresence>
  );
}

/**
 * A row of a list that moves: when rows change places (위로, 아래로) each one slides to its new place in 150ms
 * ease-out, so two rows are seen to trade; a row that is taken away folds shut in 100ms ease-in. Put the rows in a
 * `MotionRows` for the leaving. Only transform and opacity move while a row slides (the fold is the one place
 * size is animated: a line leaving where it is). Reduced motion: the rows just change.
 */
export function MotionRow({
  children,
  className,
  slides = 0.15,
  moves,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  /** The length of the slide in seconds (the day's rows: 180ms when one is added, 250ms when one goes to its new time). */
  readonly slides?: number;
  /** When given, the row slides only on a render where this changed (motion's `layoutDependency`); on any other it stands where the page puts it. */
  readonly moves?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      layout={reduce ? false : "position"}
      layoutDependency={moves}
      transition={{ layout: { duration: slides, ease: "easeOut" } }}
      exit={{
        height: 0,
        opacity: 0,
        overflow: "hidden",
        transition: { duration: reduce ? 0 : 0.1, ease: "easeIn" },
      }}
      className={className}
    >
      {children}
    </motion.li>
  );
}
