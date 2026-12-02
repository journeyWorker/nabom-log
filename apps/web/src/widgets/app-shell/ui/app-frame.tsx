import type { ReactNode } from "react";
import {
  AppBar,
  CELL_FACE,
  CELL_FRAME,
  Columns,
  MonthStepsFrame,
  MonthTiles,
  WeekdayRow,
} from "~/shared/ui/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import {
  formatMonthHead,
  isOtherYear,
  formatMonthTitle,
  monthOf,
  partsOf,
  todayOf,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { useTabs } from "../model/use-tabs.ts";
import { panelClass } from "./panel.ts";
import { Navigation } from "./tab-bar.tsx";

/**
 * The paper's frame while the app opens: the shell's paper (`panelClass`), the room for the tabs, and the tabs. Each screen puts
 * its own frame inside; a screen that lays out its own columns (`fills`: the calendar, the day, 할 일) has the whole
 * window, as the shell gives it. It is said by the frame drawn, not read from the address: `/` is the day's.
 */
export function PendingFrame({
  fills = false,
  children,
}: {
  readonly fills?: boolean;
  readonly children: ReactNode;
}) {
  const tabs = useTabs();
  const wide = useWindowClass().nav === "rail";
  return (
    <>
      <Navigation tabs={tabs} wide={wide} where="side" />
      <div className={cx(wide && "pl-rail")}>
        <div className={panelClass(fills)}>{children}</div>
      </div>
      <Navigation tabs={tabs} wide={wide} where="under" />
    </>
  );
}

/**
 * The paper while the app opens and the person is being read: this month's head, its empty frame and the tabs, in the
 * places the calendar will put them, so nothing jumps when the real screen comes: the head and the weeks are the height of the
 * window between the head and the tabs, as the calendar's are, in the calendar's columns. From 840px the column of the
 * day beside the calendar is held from the first frame (empty, as the day's own frame holds its side column), so the
 * weeks have the width they keep: what the layout is, the window's size alone says (D40).
 */
export function AppFrame({
  month = monthOf(todayOf()),
  below,
}: {
  readonly month?: YearMonth;
  /** What is under the weeks, seen by scrolling (a test puts a long body there: the head must stay over it). */
  readonly below?: ReactNode;
}) {
  const { year, month: monthNumber } = partsOf(`${month}-01`);
  /* the same reading of the window as the calendar's (`CalendarPage`): the day stands beside it from 840px */
  const beside = useWindowClass().size === "expanded";
  return (
    <PendingFrame fills>
      <Columns wide side={beside ? <div aria-hidden className="flex-1" /> : undefined}>
        <main aria-busy className="flex flex-col">
          <AppBar
            title={formatMonthHead(month)}
            titleLabel={formatMonthTitle(month)}
            compact={isOtherYear(month)}
            oneLine
            actions={<MonthStepsFrame />}
          />
          {/* the calendar's first frame: the same weekday row, month line and tiles as the calendar (the tile is the height that puts five weeks in the window, 96px at the least; the head is 56px and its 1px rule), so what is read comes into places that are there. The month line keeps its room and says nothing: the head names the month (C-17) */}
          <WeekdayRow />
          <div className="flex min-h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom)-var(--spacing-appbar)-1px-env(safe-area-inset-top)-2rem)] flex-col overflow-hidden">
            <p aria-hidden className="invisible flex h-8 items-center px-1 text-label font-bold">
              {formatMonthHead(month)}
            </p>
            <div
              role="group"
              aria-label={m.calendar_grid_label({ year, month: monthNumber })}
              aria-busy
            >
              <MonthTiles
                month={month}
                tile="max(96px, calc((100dvh - var(--bar-room, 0px) - env(safe-area-inset-bottom) - var(--spacing-appbar) - 1px - env(safe-area-inset-top) - 5.25rem) / 5))"
                renderDay={(date) => (
                  <div className={cx(CELL_FRAME, CELL_FACE, "px-0.5 pt-0.5")}>
                    <span
                      aria-hidden
                      className="tabular flex size-6 items-center justify-center text-label"
                    >
                      {partsOf(date).day}
                    </span>
                  </div>
                )}
              />
            </div>
          </div>
          {below}
        </main>
      </Columns>
    </PendingFrame>
  );
}
