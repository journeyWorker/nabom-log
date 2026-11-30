import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShortWeekday } from "~/shared/lib/dates.ts";
import { BottomSheet, DrawerTitle, Pressable } from "~/shared/ui/index.ts";
import { awayText, type UpcomingDay } from "../model/upcoming.ts";

/** What a row of the sheet needs of a day: the calendar gives {@link UpcomingDay}s, the 할 일 tab gives its cards. */
export type UpcomingRow = Pick<UpcomingDay, "key" | "date" | "title" | "away">;

/**
 * The sheet `다가오는 날`: the events, important plans and red days that are coming, all of them, in the sheet the
 * calendar's head opens and the 할 일 tab's `다가오는 날 모두 보기` opens (one sheet for the one list: D66). A row opens
 * what it stands for, as the screen that holds the sheet says. With none it says so, so the sheet is never a blank.
 *
 * The list is a timeline with its rail at the left: a 2px line joins a ring for each day, the nearest day's ring is
 * green with a green dot in it, and at the right of each ring stand the title and a chip with the weekday and `D-n`.
 * Red is not written here: a Sunday's and a holiday's colour belongs to the calendar's date files (app.design.08).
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
            {days.map((day, index) => {
              const nearest = index === 0;
              return (
                <li key={day.key}>
                  <Pressable
                    onClick={() => onOpen(day)}
                    className="group tabular flex w-full items-stretch gap-3 rounded-control text-left"
                  >
                    {/* the rail: the line runs through the row and joins the ring above to the ring below; it begins at the first ring's centre and ends at the last one's */}
                    <span aria-hidden className="relative flex w-10 shrink-0 justify-center">
                      <span
                        className={cx(
                          "absolute left-1/2 w-0.5 -translate-x-1/2 bg-border",
                          index === 0 ? "top-5" : "top-0",
                          index === days.length - 1 ? "h-5" : "bottom-0",
                        )}
                      />
                      <span
                        className={cx(
                          "relative flex size-10 items-center justify-center rounded-full border-2 bg-background",
                          nearest ? "border-primary-mark" : "border-border",
                        )}
                      >
                        <span
                          className={cx(
                            "rounded-full",
                            nearest ? "size-3 bg-primary" : "size-2 bg-border",
                          )}
                        />
                      </span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1 pt-2 pb-5">
                      <span className="w-full truncate text-body font-bold">{day.title}</span>
                      <span className="flex items-center gap-1 rounded-chip bg-tile px-2.5 py-1 text-caption font-bold text-muted-foreground transition-colors duration-instant group-active:bg-tile-pressed motion-reduce:transition-none">
                        <span>{formatShortWeekday(day.date)}</span>
                        <span aria-hidden>·</span>
                        <span>{awayText(day.away)}</span>
                      </span>
                    </span>
                  </Pressable>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
