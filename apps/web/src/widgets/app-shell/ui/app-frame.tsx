import { useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  AppBar,
  CELL_FACE,
  CELL_FRAME,
  Columns,
  MonthStepsFrame,
  MonthTiles,
  WeekdayRow,
  MonthTitle,
  UpcomingButton,
} from "~/shared/ui/index.ts";
import { useLargeText } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatMonthTitle, monthOf, partsOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { lastDialogHeight } from "../model/dialog-height.ts";
import { useTabs } from "../model/use-tabs.ts";
import { DIALOG_BACKDROP, DIALOG_PANEL, panelClass } from "./panel.ts";
import { Navigation } from "./tab-bar.tsx";
import { waitIn } from "./wait-mark.tsx";

/**
 * The body of the paper while the app opens, left empty: nothing whose size is not known yet is drawn where the screen's
 * own content will come. While it stands the app is waited for: when the answer takes long a spinner with no name
 * stands in the middle of the window, inside this body (`WaitMark`), so a wait is not read as a blank page. The bare paper of a person the device does
 * not know is this body alone (`BarePaper`); a frame puts it under the screen's head.
 */
export function PendingBody() {
  return <div ref={waitIn} data-slot="pending-body" className="min-h-0 flex-1" />;
}

/**
 * What of the screen is not on the paper while the app opens, and so fades in as the shell puts it there: the screen's
 * body under a frame that drew the rest (`PendingFrame`), or the whole screen over the bare paper (`BarePaper`).
 */
export type Arriving = "body" | "screen";

let arriving: Arriving | undefined;
/** How tall that frame's paper stands (px), as it was last laid out: its element may be gone when the shell reads it. */
let emptyFrameHeight: number | undefined;

/** What fades in once as the shell replaces what stands while the app opens (`AppShell`): read as it is first drawn. */
export const arrivingNow = (): Arriving | undefined => arriving;

/** How tall the paper of that frame stood (px): the height the screen's dialog opens from (`useDialogHeight`). */
export const standingFrameHeight = (): number | undefined => emptyFrameHeight;

/** Says, for as long as the caller stands, what of the screen that replaces it fades in. */
const useArriving = (what: Arriving | undefined): void => {
  useEffect(() => {
    if (what === undefined) return undefined;
    arriving = what;
    return () => {
      arriving = undefined;
    };
  }, [what]);
};

/**
 * The paper and nothing on it, for a person the device does not know (a first visit, a first sign-in, or one the device
 * let go): who they are, and so whether any screen is theirs, is the server's to say. Only when the answer takes long a
 * spinner with no name appears (`PendingBody`), so a wait is not read as a blank page. When it is a signed-in person's
 * screen that comes, its head and tabs too, it fades in over it; the login screens are not in the shell and do not.
 */
export function BarePaper() {
  useArriving("screen");
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PendingBody />
    </div>
  );
}

/**
 * The paper's frame while the app opens: the shell's paper (`panelClass`), the room for the tabs, and the tabs. Each screen puts
 * its own frame inside; a screen that lays out its own columns (`fills`: the calendar, the day, 할 일) has the whole
 * window, as the shell gives it. It is said by the frame drawn, not read from the address: `/` is the day's. A screen that
 * stands as a dialog from 600px (`opensAsDialog`) is framed in the shell's dialog over the scrim, whose top is where the
 * screen's will be (D144), as tall as that screen's dialog last stood on this device (`lastDialogHeight`), so the screen
 * comes into a dialog of its own height; one the device has not shown stands at the dialog's floor. A frame that draws
 * the screen's body too (`drawsBody`: the calendar's weeks) says so: the body of the others is empty and the screen's
 * comes into it with a fade.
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
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const held = tabs.dialog && columns >= 2 ? lastDialogHeight(pathname) : undefined;
  const paper = useRef<HTMLDivElement>(null);
  useArriving(drawsBody ? undefined : "body");
  useEffect(() => {
    if (drawsBody) return undefined;
    return () => {
      emptyFrameHeight = undefined;
    };
  }, [drawsBody]);
  useLayoutEffect(() => {
    const element = paper.current;
    if (drawsBody || element === null) return undefined;
    const measure = (): void => {
      emptyFrameHeight = element.getBoundingClientRect().height;
    };
    measure();
    const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    watch?.observe(element);
    return () => watch?.disconnect();
  }, [drawsBody]);
  return (
    <>
      <Navigation tabs={tabs} wide={wide} where="side" />
      <div className={cx(wide && "pl-rail", tabs.dialog && DIALOG_BACKDROP)}>
        <div
          ref={paper}
          className={cx(panelClass(fills, tabs.dialog), tabs.dialog && DIALOG_PANEL)}
          /* never under the dialog's floor (`DIALOG_PANEL`) nor over its cap */
          style={
            held === undefined
              ? undefined
              : { minHeight: `max(min(50dvh, 420px), min(${held}px, 80dvh))` }
          }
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
  const large = useLargeText();
  return (
    <PendingFrame fills drawsBody>
      <Columns wide side={beside ? <div aria-hidden className="flex-1" /> : undefined}>
        <main aria-busy className="flex flex-col">
          <AppBar
            title={<MonthTitle month={month} />}
            titleLabel={formatMonthTitle(month)}
            {...(large
              ? /* large letters: the screen's way to what is coming may take a line, so its room is here too */
                {
                  actions: <UpcomingButton month={month} className="invisible" />,
                  below: <MonthStepsFrame />,
                }
              : { actions: <MonthStepsFrame /> })}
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
