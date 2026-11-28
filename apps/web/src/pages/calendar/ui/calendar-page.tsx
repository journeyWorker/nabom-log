import { useNavigate, useSearch } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { useLayoutEffect, useState } from "react";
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
import { Button, IconButton, AppBar } from "~/shared/ui/index.ts";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { SuggestCard } from "./suggest-card.tsx";
import { InstallGuide } from "~/features/install-guide/index.ts";
import { MonthView } from "./month-view.tsx";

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

/** The month in the address, or this month when there is none. A day that is pressed opens in the day tab. */
export function CalendarPage() {
  const search = useSearch({ from: "/_app/calendar" });
  const navigate = useNavigate();
  const actions = useScheduleActions();
  const remember = useRememberOpener();
  useRestoreOpener();
  const reduce = useReducedMotion() === true;
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  const direction = useDirection(month);
  /* the title is the month of the grid drawn, not of the one asked for: while the old month leaves (75ms) the title would
     name a month nothing shows yet; it changes in the commit that draws the new month */
  const [shown, setShown] = useState<YearMonth>(month);

  const goMonth = (target: YearMonth) => void navigate({ to: "/calendar", search: { m: target } });
  const step = (by: number) => goMonth(shiftMonth(month, by));
  /* the day is a screen of the day tab: the cell that opened it is named first, so the focus is back on it when the person is */
  const openDay = (date: LocalDate) => {
    remember(`day:${date}`);
    void navigate({ to: "/day/$date", params: { date } });
  };
  const addToday = () => {
    const today = todayOf();
    remember("add-today");
    void navigate({ to: "/day/$date/new", params: { date: today } });
  };

  return (
    <main className="relative flex flex-1 flex-col gap-3 pb-4">
      <AppBar
        title={formatMonthHead(shown)}
        titleLabel={formatMonthTitle(shown)}
        compact={isOtherYear(shown)}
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
      <InstallGuide className="px-page" />
      <motion.div
        drag={reduce ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.2}
        dragSnapToOrigin
        onDragEnd={(_event, info) => {
          if (Math.abs(info.offset.x) >= SWIPE && Math.abs(info.offset.x) > Math.abs(info.offset.y))
            step(info.offset.x < 0 ? 1 : -1);
        }}
        className="relative flex flex-1 touch-pan-y flex-col overflow-x-clip"
      >
        <AnimatePresence initial={false} mode="wait" custom={direction}>
          <motion.div
            key={month}
            custom={direction}
            variants={TURN}
            initial="enter"
            animate="center"
            exit="exit"
            className="flex flex-1 flex-col"
          >
            <Drawn month={month} onDrawn={setShown} />
            <MonthView
              month={month}
              openDay={undefined}
              onSelectDay={openDay}
              onAddToday={addToday}
            />
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <SuggestCard onPromote={actions.promoteMany} />
    </main>
  );
}
