import { motion, useReducedMotion } from "motion/react";
import { CategorySticker } from "~/entities/plan-item/index.ts";
import { RoutineSticker } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AcornSticker } from "~/shared/ui/art/index.ts";
import type { DaySticker } from "../model/use-day-stickers.ts";

/** The gap between one sticker and the next as they are laid down: 60ms. */
const STEP_S = 0.06;

function Mark({ sticker, size }: { readonly sticker: DaySticker; readonly size: number }) {
  if (sticker.kind === "plan") return <CategorySticker category={sticker.category} size={size} />;
  if (sticker.kind === "acorn") return <AcornSticker size={size} />;
  return <RoutineSticker color={sticker.color} kind={sticker.sticker} size={size} />;
}

/**
 * What was stuck on the day, in one line that wraps: the plans' stickers in their category colour, the routines', and
 * the acorns. With `lay` they are put down one after another, 60ms apart, each from small and a little turned (the
 * day is looked at before the emotion is chosen); without it, or with motion reduced, they are there. `size` is the
 * sticker's diameter.
 */
export function StickerLine({
  stickers,
  size,
  lay = false,
}: {
  readonly stickers: ReadonlyArray<DaySticker>;
  readonly size: number;
  readonly lay?: boolean;
}) {
  const still = useReducedMotion() === true || !lay;
  return (
    <ul
      aria-label={m.record_today_count({ count: stickers.length })}
      className="flex flex-wrap justify-center gap-2"
    >
      {stickers.map((sticker, index) => (
        <motion.li
          key={sticker.key}
          initial={still ? false : { opacity: 0, scale: 0.3, rotate: -20 }}
          animate={{
            opacity: 1,
            scale: 1,
            rotate: 0,
            transition: {
              delay: still ? 0 : index * STEP_S,
              duration: still ? 0 : 0.24,
              ease: "easeOut",
            },
          }}
        >
          <Mark sticker={sticker} size={size} />
        </motion.li>
      ))}
    </ul>
  );
}
