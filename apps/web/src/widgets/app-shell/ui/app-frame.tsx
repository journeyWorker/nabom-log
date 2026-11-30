import type { ReactNode } from "react";
import {
  AppBar,
  CELL_FACE,
  CELL_FRAME,
  MonthTiles,
  Skeleton,
  WeekdayRow,
} from "~/shared/ui/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import {
  formatFullDate,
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
import { Navigation } from "./tab-bar.tsx";

/** The paper's frame while the app opens: the width of the screens, the room for the tabs, and the tabs. Each screen puts its own frame inside. */
export function PendingFrame({ children }: { readonly children: ReactNode }) {
  const tabs = useTabs();
  const wide = useWindowClass().nav === "rail";
  return (
    <>
      <Navigation tabs={tabs} wide={wide} where="side" />
      <div className={cx(wide && "pl-rail")}>
        <div className="mx-auto flex min-h-dvh max-w-md flex-col pb-above-bar">{children}</div>
      </div>
      <Navigation tabs={tabs} wide={wide} where="under" />
    </>
  );
}

/**
 * The paper while the app opens at the first screen, the day: its head with today's date and the places of its rows,
 * where the day will put them, so nothing jumps when the real screen comes.
 */
export function DayFrame({ date = todayOf() }: { readonly date?: string }) {
  return (
    <PendingFrame>
      <main aria-busy className="flex flex-1 flex-col">
        <AppBar title={formatFullDate(date)} />
        <div aria-hidden className="flex flex-col gap-3 px-page pt-4">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-row w-full" />
          ))}
        </div>
      </main>
    </PendingFrame>
  );
}

/**
 * The paper while the app opens and the person is being read: this month's head, its empty frame and the tabs, in the
 * places the calendar will put them, so nothing jumps when the real screen comes: the head and the weeks are the height of the
 * window between the head and the tabs, as the calendar's are.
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
  return (
    <PendingFrame>
      <main aria-busy className="flex flex-col">
        <AppBar
          title={formatMonthHead(month)}
          titleLabel={formatMonthTitle(month)}
          compact={isOtherYear(month)}
          oneLine
          actions={
            <div aria-hidden className="flex">
              <span className="flex size-target items-center justify-center">
                <IconChevronLeft size={24} />
              </span>
              <span className="flex size-target items-center justify-center">
                <IconChevronRight size={24} />
              </span>
            </div>
          }
        />
        {/* the calendar's first frame: the same weekday row, month name and tiles as the calendar (the tile is the height that puts five weeks in the window, 96px at the least), so what is read comes into places that are there */}
        <WeekdayRow />
        <div className="flex min-h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom)-var(--spacing-appbar)-env(safe-area-inset-top)-2rem)] flex-col overflow-hidden">
          <p aria-hidden className="flex h-8 items-center px-1 text-label font-bold">
            {formatMonthHead(month)}
          </p>
          <div
            role="group"
            aria-label={m.calendar_grid_label({ year, month: monthNumber })}
            aria-busy
          >
            <MonthTiles
              month={month}
              tile="max(96px, calc((100dvh - var(--bar-room, 0px) - env(safe-area-inset-bottom) - var(--spacing-appbar) - env(safe-area-inset-top) - 5.25rem) / 5))"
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
    </PendingFrame>
  );
}
