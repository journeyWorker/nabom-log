import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday } from "~/shared/lib/dates.ts";
import { BottomSheet, DrawerTitle, Pressable } from "~/shared/ui/index.ts";
import { awayText, type UpcomingDay } from "../model/upcoming.ts";

/** What a row of the sheet needs of a day: the calendar gives {@link UpcomingDay}s, the 할 일 tab gives its cards. */
export type UpcomingRow = Pick<UpcomingDay, "key" | "date" | "title" | "away">;

/**
 * The sheet `다가오는 날`: the events, important plans and red days that are coming, all of them, in the sheet the
 * calendar's head opens and the 할 일 tab's `다가오는 날 모두 보기` opens (one sheet for the one list: D66). A row opens
 * what it stands for, as the screen that holds the sheet says. With none it says so, so the sheet is never a blank.
 */
export function UpcomingSheet<Row extends UpcomingRow>({
  open,
  onOpenChange,
  days,
  onOpen,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly days: ReadonlyArray<Row>;
  readonly onOpen: (day: Row) => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <div className="flex flex-col gap-2">
        <DrawerTitle className="text-title font-bold">{m.calendar_upcoming_title()}</DrawerTitle>
        {days.length === 0 ? (
          <p className="py-2 text-body text-muted-foreground">{m.calendar_upcoming_empty()}</p>
        ) : (
          <ul className="flex flex-col">
            {days.map((day) => (
              <li key={day.key} className="border-b border-border last:border-b-0">
                <Pressable
                  onClick={() => onOpen(day)}
                  className="tabular flex h-row w-full items-center gap-3 rounded-none text-left text-body"
                >
                  <span className="w-20 shrink-0 text-muted-foreground">
                    {formatShortWeekday(day.date)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{day.title}</span>
                  <span className="shrink-0 text-label font-bold text-primary-text">
                    {awayText(day.away)}
                  </span>
                </Pressable>
              </li>
            ))}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
