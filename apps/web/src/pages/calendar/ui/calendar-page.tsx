import { useNavigate, useSearch } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  addDays,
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
import { AppBar, Button, Columns, IconButton } from "~/shared/ui/index.ts";
import {
  datedEntries,
  usePlanSnapshot,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { SuggestCard } from "./suggest-card.tsx";
import { UPCOMING_DAYS, upcomingOf } from "../model/upcoming.ts";
import { useHolidays } from "../model/use-holidays.ts";
import { DayPage } from "./day-page.tsx";
import { EntryDetailPage } from "./entry-detail.tsx";
import { entryIdOf } from "../model/address.ts";
import { MonthPicker } from "./month-picker.tsx";
import { MonthView } from "./month-view.tsx";
import { Upcoming } from "./upcoming.tsx";

/** A horizontal move past this many px turns the month. */
const SWIPE = 56;
/** The month leaves toward the side the move goes in 75ms ease-in; only then the next comes in from that side, this far, in 150ms ease-out, so two grids never show at once. */
const SLIDE = 40;
const TURN: Variants = {
  enter: (direction: number) => ({ x: direction * SLIDE, opacity: 0 }),
  center: { x: 0, opacity: 1, transition: { duration: 0.15, ease: "easeOut" } },
  exit: (direction: number) => ({
    x: -direction * SLIDE,
    opacity: 0,
    transition: { duration: 0.075, ease: "easeIn" },
  }),
};

/** Which way the month last turned: 1 toward the next, -1 toward the earlier, 0 when it has not turned. */
const useDirection = (month: YearMonth): -1 | 0 | 1 => {
  const [seen, setSeen] = useState<{ month: YearMonth; direction: -1 | 0 | 1 }>({
    month,
    direction: 0,
  });
  if (seen.month === month) return seen.direction;
  const direction = month > seen.month ? 1 : -1;
  setSeen({ month, direction });
  return direction;
};

/** Says which month is drawn, in the layout phase of the commit that draws it: the title changes before the frame is painted. */
function Drawn({
  month,
  onDrawn,
}: {
  readonly month: YearMonth;
  readonly onDrawn: (month: YearMonth) => void;
}) {
  useLayoutEffect(() => onDrawn(month), [month, onDrawn]);
  return null;
}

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

/** The days to look forward to under the calendar: events, important plans and red days of the next 30 days. */
function UpcomingDays({ onOpen }: { readonly onOpen: (date: LocalDate) => void }) {
  const today = todayOf();
  const last = addDays(today, UPCOMING_DAYS);
  const { snapshot } = usePlanSnapshot(today, last);
  const here = useHolidays(monthOf(today));
  const later = useHolidays(monthOf(last));
  const days = useMemo(() => {
    const holidays = new Map([...here.byDay, ...later.byDay]);
    return upcomingOf(today, datedEntries(snapshot), holidays);
  }, [today, snapshot, here.byDay, later.byDay]);
  return <Upcoming days={days} onOpen={onOpen} />;
}

/**
 * The calendar: one month, its five or six weeks filling the window between the head and the tabs, and under it (seen by scrolling)
 * `다가오는 날`. A press on a day opens it in the day tab; from 840px the column beside the calendar shows the day that is
 * chosen (today at first, `?d=` in the address) and a press on a day chooses it, the tab staying.
 */
export function CalendarPage() {
  const search = useSearch({ from: "/_app/calendar" });
  const navigate = useNavigate();
  const actions = useScheduleActions();
  const remember = useRememberOpener();
  useRestoreOpener();
  const reduce = useReducedMotion() === true;
  /* the day of the chosen date stands beside the calendar from 840px (expanded): in 600 to 839px the calendar has the whole width, since half of it is a week of 40px tiles (D59) */
  const beside = useWindowClass().size === "expanded";
  const [picking, setPicking] = useState(false);
  const main = useRef<HTMLElement>(null);
  const head = useHeadHeight(main);
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  const direction = useDirection(month);
  /* the title is the month of the grid drawn, not of the one asked for: while the old month leaves (75ms) the title would
     name a month nothing shows yet; it changes in the commit that draws the new month */
  const [shown, setShown] = useState<YearMonth>(month);

  const chosen: LocalDate = search.d ?? todayOf();
  const goMonth = (target: YearMonth) =>
    void navigate({
      to: "/calendar",
      search: {
        ...(target === thisMonth ? {} : { m: target }),
        ...(search.d === undefined ? {} : { d: search.d }),
        ...(search.e === undefined ? {} : { e: search.e }),
      },
    });
  const step = (by: number) => goMonth(shiftMonth(month, by));
  /* the day is a screen of the day tab: the cell that opened it is named first, so the focus is back on it when the person is */
  const openDay = (date: LocalDate) => {
    remember(`day:${date}`);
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
      <main ref={main} className="relative flex flex-col pb-4">
        <AppBar
          title={formatMonthHead(shown)}
          titleLabel={formatMonthTitle(shown)}
          compact={isOtherYear(shown)}
          onTitle={() => setPicking(true)}
          actions={
            <div className="flex shrink-0 items-center">
              {month !== thisMonth && (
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
        {/* the weeks are the window between the head and the tabs: the head is out of this box, so it stays at the top while the calendar is scrolled up to the days that are coming */}
        <div
          style={{
            minHeight: `calc(100dvh - var(--bar-room, 0px) - env(safe-area-inset-bottom) - ${head}px)`,
          }}
          className="flex flex-col"
        >
          <motion.div
            drag={reduce ? false : "x"}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            dragSnapToOrigin
            onDragEnd={(_event, info) => {
              if (
                Math.abs(info.offset.x) >= SWIPE &&
                Math.abs(info.offset.x) > Math.abs(info.offset.y)
              )
                step(info.offset.x < 0 ? 1 : -1);
            }}
            className="relative flex min-h-0 flex-1 touch-pan-y flex-col overflow-x-clip"
          >
            <AnimatePresence initial={false} mode="wait" custom={direction}>
              <motion.div
                key={month}
                custom={direction}
                variants={TURN}
                initial="enter"
                animate="center"
                exit="exit"
                className="flex min-h-0 flex-1 flex-col"
              >
                <Drawn month={month} onDrawn={setShown} />
                <MonthView
                  month={month}
                  openDay={undefined}
                  selected={beside ? chosen : undefined}
                  onSelectDay={pressDay}
                />
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
        <UpcomingDays onOpen={openDay} />
        <SuggestCard onPromote={actions.promoteMany} />
        <MonthPicker
          open={picking}
          month={month}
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
