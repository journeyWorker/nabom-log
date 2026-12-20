import { useEffect, useState, type ReactNode } from "react";
import {
  AppBar,
  CELL_FACE,
  CELL_FRAME,
  Columns,
  MonthStepsFrame,
  MonthTiles,
  WeekdayRow,
  MonthTitle,
  Spinner,
} from "~/shared/ui/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatMonthTitle, monthOf, partsOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { useTabs } from "../model/use-tabs.ts";
import { DIALOG_BACKDROP, DIALOG_PANEL, panelClass } from "./panel.ts";
import { Navigation } from "./tab-bar.tsx";

/** How long the paper waits for the server's answer before it shows that it is waiting. */
const SPINNER_AFTER_MS = 800;

/**
 * The body of the paper while the app opens, left empty: nothing whose size is not known yet is drawn where the screen's
 * own content will come. Only when the answer takes long a spinner with no name stands in its middle, so a wait is not
 * read as a blank page. The bare paper of a person the device does not know is this body alone; a frame puts it under
 * the screen's head.
 */
export function PendingBody() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SPINNER_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center">
      {slow && (
        <Spinner
          aria-hidden
          role="presentation"
          aria-label={undefined}
          className="size-6 text-muted-foreground"
        />
      )}
    </div>
  );
}

/** Whether the paper now stands on a frame that left the screen's body empty (`PendingFrame`): read by the shell as it replaces it. */
let emptyFrame = false;

/** Whether the open frame the shell replaces left the screen's body empty: what comes there then fades in once (`AppShell`). */
export const emptyFrameStanding = (): boolean => emptyFrame;

/**
 * The paper's frame while the app opens: the shell's paper (`panelClass`), the room for the tabs, and the tabs. Each screen puts
 * its own frame inside; a screen that lays out its own columns (`fills`: the calendar, the day, 할 일) has the whole
 * window, as the shell gives it. It is said by the frame drawn, not read from the address: `/` is the day's. A screen that
 * stands as a dialog from 600px (`opensAsDialog`) is framed in the shell's dialog over the scrim, at its full height. A frame that draws the screen's body too (`drawsBody`: the calendar's weeks) says so: the body of the
 * others is empty and the screen's comes into it with a fade.
 */
export function PendingFrame({
  fills = false,
  drawsBody = false,
  children,
}: {
  readonly fills?: boolean;
  readonly drawsBody?: boolean;
  readonly children: ReactNode;
}) {
  const tabs = useTabs();
  const { nav, columns } = useWindowClass();
  const wide = nav === "rail";
  useEffect(() => {
    if (drawsBody) return undefined;
    emptyFrame = true;
    return () => {
      emptyFrame = false;
    };
  }, [drawsBody]);
  return (
    <>
      <Navigation tabs={tabs} wide={wide} where="side" />
      <div className={cx(wide && "pl-rail", tabs.dialog && DIALOG_BACKDROP)}>
        <div
          className={cx(
            panelClass(fills, tabs.dialog),
            tabs.dialog && DIALOG_PANEL,
            /* the dialog is held at its full height: how tall the screen will be is not known yet, and at the full height its head is where every screen that reaches it puts its own (the settings') */
            tabs.dialog && "two:h-[80dvh]",
          )}
        >
          {children}
        </div>
      </div>
      <Navigation tabs={tabs} wide={wide} where="under" covered={tabs.dialog && columns >= 2} />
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
    <PendingFrame fills drawsBody>
      <Columns wide side={beside ? <div aria-hidden className="flex-1" /> : undefined}>
        <main aria-busy className="flex flex-col">
          <AppBar
            title={<MonthTitle month={month} />}
            titleLabel={formatMonthTitle(month)}
            actions={<MonthStepsFrame />}
          />
          {/* the calendar's first frame: the same weekday row and tiles as the calendar (the tile is the height that puts five weeks in the window, 96px at the least; the head is 56px and its 1px rule), so what is read comes into places that are there. The first week stands right under the weekday row, as the calendar's does: the month's name is the head's (C-22) */}
          <WeekdayRow />
          <div className="flex min-h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom)-var(--spacing-appbar)-1px-env(safe-area-inset-top)-2rem)] flex-col overflow-hidden">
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
