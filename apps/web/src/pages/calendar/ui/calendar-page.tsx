import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import {
  monthOf,
  shiftMonth,
  todayOf,
  formatMonthHead,
  isOtherYear,
  formatMonthTitle,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import {
  AppBar,
  BottomSheet,
  Button,
  Columns,
  DrawerTitle,
  IconButton,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { useScheduleActions, type Entry } from "~/entities/plan-item/index.ts";
import { SuggestCard } from "./suggest-card.tsx";
import { awayText, useUpcomingDays } from "~/features/upcoming-days/index.ts";
import { DayPage } from "./day-page.tsx";
import { EntryDetailPage } from "./entry-detail.tsx";
import { entryIdOf } from "../model/address.ts";
import { MonthPicker } from "./month-picker.tsx";
import { Upcoming } from "./upcoming.tsx";

/** How tall the head is now (56px and the top safe area; two lines for the month of another year): the weeks of the month take the rest of the window. */
const useHeadHeight = (page: RefObject<HTMLElement | null>): number => {
  const [height, setHeight] = useState(56);
  useLayoutEffect(() => {
    const bar = page.current?.querySelector("[data-slot=app-bar]");
    if (bar === null || bar === undefined || typeof ResizeObserver === "undefined")
      return undefined;
    const read = (): void => setHeight(bar.getBoundingClientRect().height);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [page]);
  return height;
};

/**
 * The calendar: the months one under the other with no end that matters, in the window between the head and the tabs;
 * the head names the month that has most of the window, and a swipe across turns one. A press on a day opens it in the
 * day tab; from 840px the column beside the calendar shows the day that is chosen (today at first, `?d=` in the address)
 * and a press on a day chooses it, the tab staying. `다가오는 날` is a sheet from the head (D72). The address `?m=` follows
 * the month in the window once it settles.
 */
export function CalendarPage() {
  const search = useSearch({ from: "/_app/calendar" });
  const navigate = useNavigate();
  const actions = useScheduleActions();
  const remember = useRememberOpener();
  useRestoreOpener();
  /* the day of the chosen date stands beside the calendar from 840px (expanded): in 600 to 839px the calendar has the whole width, since half of it is a week of 40px tiles (D59) */
  const beside = useWindowClass().size === "expanded";
  const [picking, setPicking] = useState(false);
  const [coming, setComing] = useState(false);
  const main = useRef<HTMLElement>(null);
  const head = useHeadHeight(main);
  const { days: upcoming, status: upcomingStatus } = useUpcomingDays();
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  /* the title is the month that has most of the window, and it changes as the window moves */
  const [shown, setShown] = useState<YearMonth>(month);
  const settle = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  const chosen: LocalDate = search.d ?? todayOf();
  const goMonth = (target: YearMonth, replace = false) =>
    void navigate({
      to: "/calendar",
      search: {
        ...(target === thisMonth ? {} : { m: target }),
        ...(search.d === undefined ? {} : { d: search.d }),
        ...(search.e === undefined ? {} : { e: search.e }),
      },
      replace,
    });
  /* the address follows the window once it stops moving: a month the person passed on the way is not kept */
  const seen = (next: YearMonth): void => {
    setShown(next);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      if (next !== month) goMonth(next, true);
    }, 200);
  };
  const step = (by: number) => goMonth(shiftMonth(month, by));
  /* the day is a screen of the day tab: the cell that opened it is named first, so the focus is back on it when the person is */
  const openDay = (date: LocalDate) => {
    remember(`day:${date}`);
    setComing(false);
    void navigate({ to: "/day/$date", params: { date } });
  };
  /* from 840px the day is chosen for the column beside the calendar and the tab stays; under it (and in 600 to 839px) the day opens in the day tab */
  const pressDay = (date: LocalDate) => {
    if (!beside) return openDay(date);
    void navigate({
      to: "/calendar",
      search: { ...(search.m === undefined ? {} : { m: search.m }), d: date },
      replace: true,
    });
  };
  /* a block of the day in the column beside the calendar: the plan opens in that column, the calendar and its day stay */
  const openEntry = (entry: Entry) => {
    remember(entry.key);
    void navigate({
      to: "/calendar",
      search: {
        ...(search.m === undefined ? {} : { m: search.m }),
        d: entry.on,
        e: entryIdOf(entry),
      },
      replace: search.e !== undefined,
    });
  };
  /* the first row of the sheet, said as the sheet says it; not before the plans are read (the red days alone would name a day that is not the first) */
  const nearest = upcomingStatus === "success" ? upcoming[0] : undefined;

  return (
    <Columns
      wide
      sideOpen={beside && search.e !== undefined}
      side={
        !beside ? undefined : search.e === undefined ? (
          <DayPage key={chosen} date={chosen} embedded onOpenEntry={openEntry} />
        ) : (
          <EntryDetailPage key={search.e} date={chosen} id={search.e} />
        )
      }
    >
      <main ref={main} className="relative flex flex-col">
        <AppBar
          title={formatMonthHead(shown)}
          titleLabel={formatMonthTitle(shown)}
          compact={isOtherYear(shown)}
          onTitle={() => setPicking(true)}
          actions={
            <div className="flex shrink-0 items-center">
              <Button
                variant="ghost"
                size="touch"
                className="gap-1 px-2"
                onClick={() => setComing(true)}
              >
                {m.calendar_upcoming_title()}
                {nearest !== undefined && (
                  <span className="tabular text-caption font-bold text-primary-text">
                    {awayText(nearest.away)}
                  </span>
                )}
              </Button>
              {shown !== thisMonth && (
                <Button
                  variant="ghost"
                  size="touch"
                  className="min-w-target px-2"
                  onClick={() => goMonth(thisMonth)}
                >
                  {m.common_today()}
                </Button>
              )}
              <IconButton variant="ghost" label={m.common_prev_month()} onClick={() => step(-1)}>
                <IconChevronLeft size={24} />
              </IconButton>
              <IconButton variant="ghost" label={m.common_next_month()} onClick={() => step(1)}>
                <IconChevronRight size={24} />
              </IconButton>
            </div>
          }
        />
        {/* the calendar takes the window between the head and the tabs: its months scroll inside it, so the head stays */}
        <div
          style={{
            height: `calc(100dvh - var(--bar-room, 0px) - env(safe-area-inset-bottom) - ${head}px)`,
          }}
          className="flex min-h-0 flex-col"
        >
          <SuggestCard onPromote={actions.promoteMany} />
          <DayCalendar
            mode="day"
            fill
            month={month}
            selected={beside ? chosen : undefined}
            onSelect={pressDay}
            onVisibleMonth={seen}
          />
        </div>
        <BottomSheet open={coming} onOpenChange={setComing}>
          <div className="flex flex-col gap-2">
            <DrawerTitle className="text-title font-bold">
              {m.calendar_upcoming_title()}
            </DrawerTitle>
            <Upcoming days={upcoming} onOpen={openDay} />
          </div>
        </BottomSheet>
        <MonthPicker
          open={picking}
          month={shown}
          onClose={() => setPicking(false)}
          onPick={(target) => {
            setPicking(false);
            goMonth(target);
          }}
        />
      </main>
    </Columns>
  );
}
