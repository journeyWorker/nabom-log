import { m } from "~/shared/i18n/index.ts";
import { BottomSheet, DrawerTitle, ReorderList } from "~/shared/ui/index.ts";
import type { UpcomingLineData } from "../model/upcoming.ts";
import { UpcomingLine } from "./upcoming-line.tsx";

/** What a row of the sheet needs of a day: the calendar gives its days as lines (`lineOf`), the 할 일 tab gives its cards. */
export type UpcomingRow = UpcomingLineData;

/** A red day is in the order where the others leave it, and is never carried itself. */
export const isRedDay = (row: Pick<UpcomingRow, "key">): boolean => row.key.startsWith("holiday:");

/**
 * The sheet `다가오는 날`: the events, important plans and red days that are coming, all of them, in the sheet the
 * calendar's head opens and the 할 일 tab's `다가오는 날 모두 보기` opens (one sheet for the one list: D66). They stand in
 * the person's order (D100), carried by their handles (`ReorderList`); a red day has no handle and stands where the others
 * leave it. Each is the line the 할 일 tab's card has (`UpcomingLine`: the title, the day, and how long to wait at the
 * end), one list in one shape. A row opens what it stands for, as the screen that holds the sheet says. With none it says
 * so, so the sheet is never a blank. Red is not written here: a Sunday's and a holiday's colour belongs to the calendar's
 * date files (app.design.08).
 */
export function UpcomingSheet<Row extends UpcomingRow>({
  open,
  onOpenChange,
  days,
  onOpen,
  onReorder,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** The rows in the order they stand. */
  readonly days: ReadonlyArray<Row>;
  readonly onOpen: (day: Row) => void;
  /** The rows in their new order, once one is let go elsewhere or moved by a button. */
  readonly onReorder: (keys: ReadonlyArray<string>) => Promise<boolean>;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <div className="flex flex-col gap-2">
        <DrawerTitle className="text-title font-bold">{m.calendar_upcoming_title()}</DrawerTitle>
        {days.length === 0 ? (
          <p className="py-2 text-body text-muted-foreground">{m.calendar_upcoming_empty()}</p>
        ) : (
          <ReorderList
            items={days}
            keyOf={(day) => day.key}
            nameOf={(day) => day.title}
            fixed={isRedDay}
            onReorder={onReorder}
            className="flex flex-col gap-0.5"
            rowClassName="overflow-hidden rounded-control bg-card"
          >
            {(day) => <UpcomingLine line={day} onOpen={() => onOpen(day)} />}
          </ReorderList>
        )}
      </div>
    </BottomSheet>
  );
}
