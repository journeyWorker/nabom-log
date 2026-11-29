import { m } from "~/shared/i18n/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { Button, IconButton } from "~/shared/ui/index.ts";

/**
 * The calendar's way along the months: `‹ ›` one month back and on, and `오늘` (the one way back to today, there only
 * while another month is shown). It is the one group the calendar tab's head and the head of every picker are made of.
 */
export function MonthSteps({
  away,
  onStep,
  onToday,
}: {
  /** A month other than this one is shown: `오늘` is there. */
  readonly away: boolean;
  readonly onStep: (by: -1 | 1) => void;
  readonly onToday: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center">
      {away && (
        <Button variant="ghost" size="touch" className="min-w-target px-2" onClick={onToday}>
          {m.common_today()}
        </Button>
      )}
      <IconButton variant="ghost" label={m.common_prev_month()} onClick={() => onStep(-1)}>
        <IconChevronLeft size={24} />
      </IconButton>
      <IconButton variant="ghost" label={m.common_next_month()} onClick={() => onStep(1)}>
        <IconChevronRight size={24} />
      </IconButton>
    </div>
  );
}
