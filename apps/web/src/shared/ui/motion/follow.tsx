import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useReducedMotion } from "./reduced-motion.ts";
import type { EASES } from "./tokens.ts";

/**
 * What stands under a list that a person makes longer (the line that adds, and the sections below it): when the person
 * changes the list (`turn` changes) it is carried to its new place in `slides` seconds, ease-out, so it does not jump a
 * row's height (D40: what a person does gives its surroundings room, smoothly). `ease` is for a list whose own rows slide
 * on another curve, so what stands under them does not run into them on the way. Whatever else moves it (a read that
 * brought the list, another day's) moves it at once, with nothing sliding: it is measured only when `turn` changes
 * (motion's `layoutDependency`). Only its position moves (`transform`). Reduced motion: it just moves.
 */
export function Follow({
  slides,
  ease = "easeOut",
  turn,
  children,
}: {
  readonly slides: number;
  readonly ease?: "easeOut" | (typeof EASES)["enter"];
  readonly turn: number;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      layout={reduce ? false : "position"}
      layoutDependency={turn}
      transition={{ layout: { duration: slides, ease } }}
      data-slot="follow"
      className="flex flex-col"
    >
      {children}
    </motion.div>
  );
}
