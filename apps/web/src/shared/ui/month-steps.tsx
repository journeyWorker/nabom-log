import { m } from "../i18n/index.ts";
import { IconChevronLeft, IconChevronRight } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";
import { Fade } from "./motion/fade.tsx";
import { Button } from "./waiting-button.tsx";

/** A press target inside the well steps up to the card's face (the well is the tile's, so the tile's own hover would not show). */
export const WELL_PRESS = "hover:bg-card dark:hover:bg-card";

/** The well: 48px tall (44px targets and 2px of well around them), so it stands 4px off the top and the foot of a 56px head. */
const WELL = "flex shrink-0 items-center gap-0.5 rounded-full bg-tile p-0.5";

/**
 * The way along the months (or, on the day tab, the weeks): one well pill holding `‹`, `오늘` (the one way back to today,
 * there only while another month or week is shown) and `›`, each a 44px target. `오늘`'s place is held whether it is
 * there or not, so it fades in and out of it and `‹ ›` stay under the finger that presses one again and again (#144;
 * D40). It is the one group of every screen that steps through periods: the heads of the calendar, the day, the growth
 * and the album tabs, and the head of every picker. The chevron is for stepping months and weeks only (D44).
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
      <IconButton
        variant="ghost"
        label={weeks ? m.day_week_prev() : m.common_prev_month()}
        className={WELL_PRESS}
        onClick={() => onStep(-1)}
      >
        <IconChevronLeft size={24} />
      </IconButton>
      <Fade face={away && "today"} className="size-target">
        <Button variant="ghost" size="icon-touch" className={WELL_PRESS} onClick={onToday}>
          {m.common_today()}
        </Button>
      </Fade>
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

/** The same well while the screen is read (the first frame of a tab): its size and its chevrons, nothing to press. */
export function MonthStepsFrame() {
  return (
    <div aria-hidden className={WELL}>
      <span className="flex size-target items-center justify-center">
        <IconChevronLeft size={24} />
      </span>
      <span className="size-target" />
      <span className="flex size-target items-center justify-center">
        <IconChevronRight size={24} />
      </span>
    </div>
  );
}
