import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { partsOf, type YearMonth } from "~/shared/lib/dates.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { BottomSheet, DrawerTitle, IconButton, Pressable } from "~/shared/ui/index.ts";
import { WELL_PRESS } from "~/widgets/day-calendar/index.ts";

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/**
 * The sheet that opens from the name of the month: the year with its step and the twelve months; a press on one turns the
 * calendar to it and closes the sheet. The month the calendar shows is marked.
 */
export function MonthPicker({
  open,
  month,
  onClose,
  onPick,
}: {
  readonly open: boolean;
  readonly month: YearMonth;
  readonly onClose: () => void;
  readonly onPick: (month: YearMonth) => void;
}) {
  const shown = partsOf(`${month}-01`);
  const [year, setYear] = useState(shown.year);
  const [seen, setSeen] = useState(month);
  if (seen !== month) {
    setSeen(month);
    setYear(shown.year);
  }
  return (
    <BottomSheet open={open} onOpenChange={(next) => !next && onClose()}>
      <div className="flex flex-col gap-3">
        <DrawerTitle className="text-title font-bold">{m.calendar_pick_title()}</DrawerTitle>
        <div className="flex items-center justify-between rounded-full bg-tile p-1">
          <IconButton
            variant="ghost"
            label={m.calendar_pick_year_prev()}
            className={WELL_PRESS}
            onClick={() => setYear(year - 1)}
          >
            <IconChevronLeft size={24} />
          </IconButton>
          <span className="tabular text-label font-bold">{year}</span>
          <IconButton
            variant="ghost"
            label={m.calendar_pick_year_next()}
            className={WELL_PRESS}
            onClick={() => setYear(year + 1)}
          >
            <IconChevronRight size={24} />
          </IconButton>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {MONTHS.map((each) => {
            const value = `${year}-${String(each).padStart(2, "0")}`;
            const here = value === month;
            return (
              <Pressable
                key={each}
                aria-pressed={here}
                onClick={() => onPick(value)}
                className={cx(
                  "tabular flex h-target items-center justify-center rounded-control text-body",
                  here ? "selected-mark font-bold" : "bg-tile",
                )}
              >
                {m.calendar_pick_month_option({ month: each })}
              </Pressable>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
