import { motion } from "motion/react";
import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** A slide this far to the side skips the to-do in hand (px). */
const SWIPE = 56;

/**
 * The to-do in hand, at the top of the place screen: its title (an event's to-do has the event's name before it), `1 / 2`
 * when several are held, and where it was put once it is. Several can be slid to the side to skip the one in hand, or
 * pressed `건너뛰기`; the slide is the same as the button, which is there for a hand that does not slide.
 */
export function HeldCard({
  title,
  at,
  total,
  where,
  onSkip,
}: {
  readonly title: string;
  readonly at: number;
  readonly total: number;
  /** Where it was put, once it is. */
  readonly where: string | undefined;
  /** Skips it; there only while several are held and the one in hand is not put. */
  readonly onSkip: (() => void) | undefined;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-1">
      <motion.div
        data-slot="held-card"
        drag={reduce || onSkip === undefined ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.3}
        dragSnapToOrigin
        onDragEnd={(_event, info) => {
          if (Math.abs(info.offset.x) >= SWIPE) onSkip?.();
        }}
        className="flex touch-pan-y items-center justify-between gap-3 rounded-surface bg-kind-todo-soft px-4 py-3"
      >
        <div className="flex min-w-0 flex-col">
          <span className="line-clamp-2 break-words text-body font-bold">{title}</span>
          {where !== undefined && (
            <span className="tabular text-caption text-muted-foreground">{where}</span>
          )}
        </div>
        {total > 1 && (
          <span className="tabular shrink-0 text-label text-muted-foreground">
            {m.plan_place_count({ at, total })}
          </span>
        )}
      </motion.div>
      {onSkip !== undefined && (
        <Button variant="ghost" size="touch" className="self-end" onClick={onSkip}>
          {m.plan_sheet_skip()}
        </Button>
      )}
    </div>
  );
}
