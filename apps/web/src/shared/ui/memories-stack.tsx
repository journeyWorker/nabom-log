import { motion, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { m } from "../i18n/index.ts";
import { cn } from "../lib/classes/index.ts";
import { Pressable } from "./button.tsx";
import { SPRINGS } from "./motion/tokens.ts";

const BEHIND: ReadonlyArray<{ readonly x: number; readonly rotate: number }> = [
  { x: 8, rotate: 6 },
  { x: -8, rotate: -6 },
];

const behind = (at: number): Variants => {
  const place = BEHIND[at] ?? { x: 0, rotate: 0 };
  return {
    rest: { x: `${place.x}%`, y: 6 * (at + 1), rotate: place.rotate, scale: 1 - 0.05 * (at + 1) },
    spread: {
      x: `${place.x * 1.6}%`,
      y: 4 * (at + 1),
      rotate: place.rotate * 1.5,
      scale: 1 - 0.04 * (at + 1),
    },
  };
};

/**
 * The photos of a day as a pile: Avara's `memories-card` (motion) without its swipe, its 3D tilt, its blur and its
 * words, at the size of what holds it (`className` gives the width; the cards are 4 by 5). The first photo is the front
 * card, straight; the second and the third rest behind it, tilted out to either side and a little smaller, the way photos
 * stuck in a paper diary overlap (D93). With `onOpen` it is one press, named by `label`: a pointer over it spreads the
 * cards a little, a press sinks it and opens the photos. Without, it is a picture of `label` that takes no press and
 * does not spread, and with no `label` either it is a place with no photo, which a reader is not told of. `more` is the number of photos past the three, a tag at the corner, which fades where it stands
 * while something else speaks there (`moreHidden`). One photo is one card. Reduced motion: the pile is drawn at rest and does not spread.
 */
export function MemoriesStack({
  pictures,
  more = 0,
  moreHidden = false,
  label,
  onOpen,
  className,
}: {
  /** The pictures, the front one first; three at most are drawn. */
  readonly pictures: ReadonlyArray<ReactNode>;
  readonly more?: number;
  readonly moreHidden?: boolean;
  readonly label?: string | undefined;
  readonly onOpen?: (() => void) | undefined;
  readonly className?: string;
}) {
  const [front, ...rest] = pictures.slice(0, 3);
  const pile = (
    <motion.span
      initial="rest"
      animate="rest"
      {...(onOpen === undefined ? {} : { whileHover: "spread", whileTap: { scale: 0.97 } })}
      transition={SPRINGS.settle}
      className="relative block aspect-[4/5] w-full"
    >
      {rest
        .map((picture, at) => (
          <motion.span
            key={at}
            aria-hidden
            variants={behind(at)}
            transition={SPRINGS.settle}
            className="absolute inset-0 overflow-hidden rounded-surface bg-card shadow-raised ring-1 ring-border"
          >
            {picture}
          </motion.span>
        ))
        .toReversed()}
      <span className="absolute inset-0 overflow-hidden rounded-surface bg-card shadow-overlay ring-1 ring-border">
        {front}
      </span>
      {more > 0 && (
        <span
          aria-hidden
          className={cn(
            "tabular absolute right-2 bottom-2 rounded-full bg-card px-2 py-0.5 text-caption font-bold text-foreground shadow-raised transition-opacity duration-fast motion-reduce:transition-none",
            moreHidden && "opacity-0",
          )}
        >
          {m.record_photo_more({ count: more })}
        </span>
      )}
    </motion.span>
  );
  if (onOpen === undefined)
    return (
      <div
        {...(label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
        data-slot="memories-stack"
        className={cn("p-2", className)}
      >
        {pile}
      </div>
    );
  return (
    <Pressable
      aria-label={label}
      onClick={onOpen}
      data-slot="memories-stack"
      className={cn("block rounded-surface p-2", className)}
    >
      {pile}
    </Pressable>
  );
}
