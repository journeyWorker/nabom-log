import { m } from "~/shared/i18n/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { Button, IconButton } from "~/shared/ui/index.ts";

/** A press target inside the well steps up to the card's face (the well is the tile's, so the tile's own hover would not show). */
export const WELL_PRESS = "hover:bg-card dark:hover:bg-card";

/**
 * The calendar's way along the months (or, on the day tab, the weeks): one well pill holding `‹`, `오늘` (the one way back
 * to today, there only while another month or week is shown) and `›`, each a 44px target. It is the one group the calendar
 * tab's head, the head of every picker and the day tab's head are made of. The chevron is for stepping months and weeks
 * only (D44).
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
    <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-tile p-1">
      <IconButton
        variant="ghost"
        label={weeks ? m.day_week_prev() : m.common_prev_month()}
        className={WELL_PRESS}
        onClick={() => onStep(-1)}
      >
        <IconChevronLeft size={24} />
      </IconButton>
      {away && (
        <Button
          variant="ghost"
          size="touch"
          className={`min-w-target px-3 ${WELL_PRESS}`}
          onClick={onToday}
        >
          {m.common_today()}
        </Button>
      )}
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
