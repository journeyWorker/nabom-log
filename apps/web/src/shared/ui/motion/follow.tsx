import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/**
 * What stands under a list that a person makes longer (the line that adds, and the sections below it): when the list
 * grows it is carried down to its new place in `slides` seconds, ease-out, so it does not jump a row's height (D40: what
 * a person does gives its surroundings room, smoothly). Only its position moves (`transform`). Reduced motion: it just moves.
 */
export function Follow({
  slides,
  children,
}: {
  readonly slides: number;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion() === true;
  return (
    <motion.div
      layout={reduce ? false : "position"}
      transition={{ layout: { duration: slides, ease: "easeOut" } }}
      className="flex flex-col"
    >
      {children}
    </motion.div>
  );
}
