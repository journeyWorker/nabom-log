import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { DURATIONS, EASES } from "./tokens.ts";

const ROLL = {
  /** the new number comes from below when it is more and from above when it is less, a glyph's height away */
  from: (turn: 1 | -1) => ({ opacity: 0, y: turn > 0 ? "100%" : "-100%" }),
  rest: { opacity: 1, y: 0, transition: { duration: DURATIONS.base, ease: EASES.enter } },
  /** the number that goes leaves the other way, in the same length and curve, so the two keep one distance */
  gone: (turn: 1 | -1) => ({
    opacity: 0,
    y: turn > 0 ? "-100%" : "100%",
    transition: { duration: DURATIONS.base, ease: EASES.enter },
  }),
} as const;

/**
 * One number of a line that a person's press changes: when the value changes it rolls, the new number coming in over
 * `duration-base` while the old one leaves, and the number is one piece (`12` rolls as `12`, not by digit). The width
 * of the cell is the new number's from the first frame; what stands after it is the line's to carry (`layout`).
 * Only a number that changed moves, because only its key changes. A line that does not move for a change (a read that
 * came late, another day) is drawn again whole by its owner (`key`), so no roll is under way for it.
 *
 * The cell is for the eye: what is read to a reader is the sentence the line puts beside it.
 */
export function Roll({
  value,
  shift = DURATIONS.base,
}: {
  readonly value: number;
  /** The length (seconds) of the carry of this cell when what is before it changes its length. */
  readonly shift?: number;
}) {
  const [turn, setTurn] = useState<{ value: number; turn: 1 | -1 }>({ value, turn: 1 });
  if (turn.value !== value) setTurn({ value, turn: value > turn.value ? 1 : -1 });
  return (
    <motion.span
      layout="position"
      data-slot="roll"
      transition={{ layout: { duration: shift, ease: EASES.enter } }}
      className="relative inline-block"
    >
      <AnimatePresence initial={false} mode="popLayout" custom={turn.turn}>
        <motion.span
          key={value}
          custom={turn.turn}
          variants={ROLL}
          initial="from"
          animate="rest"
          exit="gone"
          className="inline-block"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}
