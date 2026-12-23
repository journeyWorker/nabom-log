import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { m } from "../i18n/index.ts";
import { IconChevronLeft, IconChevronRight } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";
import { DURATIONS, EASES, useReducedMotion } from "./motion/index.ts";
import { Button } from "./waiting-button.tsx";

/** A press target inside the well steps up to the card's face (the well is the tile's, so the tile's own hover would not show). */
export const WELL_PRESS = "hover:bg-card dark:hover:bg-card";

/** The well: 48px tall (44px targets and 2px of well around them), so it stands 4px off the top and the foot of a 56px head. */
const WELL = "flex shrink-0 items-center gap-0.5 rounded-full bg-tile p-0.5";

/**
 * The way along the months (or, on the day tab, the weeks): one well pill holding `오늘` (the one way back to today,
 * there only while another month or week is shown), `‹` and `›`, each a 44px target. `오늘` stands left of the two, and
 * the group stands at the right end of its row, so `‹ ›` stay under the finger that presses one again and again while
 * `오늘` comes and goes (#144; D40). It is the one group of every screen that steps through periods: the heads of the
 * calendar, the day, the growth and the album tabs, and the head of every picker. The chevron is for stepping months
 * and weeks only (D44).
 */
export function MonthSteps({
  away,
  unit = "month",
  onStep,
  onToday,
}: {
  /** Another month (or week) than this one is shown: `오늘` is there. */
  readonly away: boolean;
  readonly unit?: "month" | "week";
  readonly onStep: (by: -1 | 1) => void;
  readonly onToday: () => void;
}) {
  const weeks = unit === "week";
  return (
    <div data-slot="month-steps" className={WELL}>
      <AnimatePresence initial={false}>
        {away && <Today key="today" onToday={onToday} />}
      </AnimatePresence>
      <IconButton
        variant="ghost"
        label={weeks ? m.day_week_prev() : m.common_prev_month()}
        className={WELL_PRESS}
        onClick={() => onStep(-1)}
      >
        <IconChevronLeft size={24} />
      </IconButton>
      <IconButton
        variant="ghost"
        label={weeks ? m.day_week_next() : m.common_next_month()}
        className={WELL_PRESS}
        onClick={() => onStep(1)}
      >
        <IconChevronRight size={24} />
      </IconButton>
    </div>
  );
}

/**
 * `오늘` at the left of `‹ ›`: the well grows at its left as it fades in (200ms), and gives the room back as it fades out
 * (150ms); what is leaving takes no press and is not read. With reduced motion it only fades. The row's gap is counted
 * inside its width (`-mr-0.5` out, `mr-0.5` in), so nothing of it is left at no width.
 */
function Today({ onToday }: { readonly onToday: () => void }) {
  const present = useIsPresent();
  const reduce = useReducedMotion();
  return (
    <motion.div
      inert={!present}
      aria-hidden={!present || undefined}
      initial={reduce ? { opacity: 0 } : { width: 0, opacity: 0 }}
      animate={{
        width: "auto",
        opacity: 1,
        transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
      }}
      exit={{
        ...(reduce ? {} : { width: 0 }),
        opacity: 0,
        transition: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
      }}
      /* the margin of the clip is the button's focus ring */
      className="-mr-0.5 flex min-w-0 justify-end overflow-clip [overflow-clip-margin:2px]"
    >
      <Button
        variant="ghost"
        size="touch"
        className={`mr-0.5 min-w-target px-3 ${WELL_PRESS}`}
        onClick={onToday}
      >
        {m.common_today()}
      </Button>
    </motion.div>
  );
}

/** The same well while the screen is read (the first frame of a tab): its place and its chevrons, nothing to press. */
export function MonthStepsFrame() {
  return (
    <div aria-hidden className={WELL}>
      {/* as large as the buttons to come, which grow with the text (`size-11`): the head is as tall from the start */}
      <span className="flex size-11 items-center justify-center">
        <IconChevronLeft size={24} />
      </span>
      <span className="flex size-11 items-center justify-center">
        <IconChevronRight size={24} />
      </span>
    </div>
  );
}
