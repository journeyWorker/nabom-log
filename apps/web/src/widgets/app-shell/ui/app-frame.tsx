import type { ReactNode } from "react";
import { AppBar } from "~/shared/ui/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/cx.ts";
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
import { useWide } from "~/shared/lib/use-wide.ts";
import { useTabs } from "../model/use-tabs.ts";
import { CELL_FRAME, MonthFrame, StartPlace } from "./month-frame.tsx";
import { Navigation } from "./tab-bar.tsx";

/** The paper's frame while the app opens: the width of the screens, the room for the tabs, and the tabs. Each screen puts its own frame inside. */
export function PendingFrame({ children }: { readonly children: ReactNode }) {
  const tabs = useTabs();
  const wide = useWide();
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
            <div key={row} className="h-row w-full rounded-control bg-muted" />
          ))}
        </div>
      </main>
    </PendingFrame>
  );
}

/**
 * The paper while the app opens and the person is being read: this month's head, its empty frame and the tabs, in the
 * places the calendar will put them, so nothing jumps when the real screen comes. This month keeps the room of the
 * first month's two lines under the grid (`StartPlace`), as the calendar does while it reads.
 */
export function AppFrame({ month = monthOf(todayOf()) }: { readonly month?: YearMonth }) {
  const { year, month: monthNumber } = partsOf(`${month}-01`);
  return (
    <PendingFrame>
      <main aria-busy className="flex flex-1 flex-col gap-3 pb-4">
        <AppBar
          title={formatMonthHead(month)}
          titleLabel={formatMonthTitle(month)}
          compact={isOtherYear(month)}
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
        <div className="flex flex-1 flex-col gap-2">
          <MonthFrame
            month={month}
            label={m.calendar_grid_label({ year, month: monthNumber })}
            busy
            renderDay={(date) => (
              <div className={cx(CELL_FRAME, "px-0.5 pt-0.5")}>
                <span
                  aria-hidden
                  className="tabular flex size-6 items-center justify-center text-label"
                >
                  {partsOf(date).day}
                </span>
              </div>
            )}
          />
          <p aria-hidden className="tabular px-page text-label">
            <span className="text-title">&nbsp;</span>
          </p>
          {month === monthOf(todayOf()) && <StartPlace />}
        </div>
      </main>
    </PendingFrame>
  );
}
