import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  monthOf,
  todayOf,
  isOtherYear,
  formatMonthTitle,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import { onPhotoPlaceAsked, openDayAnew } from "~/shared/lib/day-place.ts";
import { monthAskedBy, useAskedMonth } from "~/shared/lib/history/index.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { AppBar, Button, Columns, MonthSteps, MonthTitle } from "~/shared/ui/index.ts";
import { DayCalendar, type CalendarMoves } from "~/widgets/day-calendar/index.ts";
import { useScheduleActions, type Entry } from "~/entities/plan-item/index.ts";
import { SuggestCard } from "./suggest-card.tsx";
import {
  awayText,
  lineOf,
  UpcomingSheet,
  useUpcomingDays,
} from "~/features/upcoming-days/index.ts";
import { DayPage } from "./day-page.tsx";
import { EntryDetailPage } from "./entry-detail.tsx";
import { entryIdOf } from "../model/address.ts";
import { MonthPicker } from "./month-picker.tsx";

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
  const router = useRouter();
  const actions = useScheduleActions();
  const remember = useRememberOpener();
  const askedMonth = useAskedMonth();
  useRestoreOpener();
  /* the day of the chosen date stands beside the calendar from 840px (expanded): in 600 to 839px the calendar has the whole width, since half of it is a week of 40px tiles (D59) */
  const beside = useWindowClass().size === "expanded";
  const [picking, setPicking] = useState(false);
  const [coming, setComing] = useState(false);
  const { days: upcoming, ordered, order, status: upcomingStatus } = useUpcomingDays();
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  /* the title is the month that has most of the window, and it changes as the window moves */
  const [shown, setShown] = useState<YearMonth>(month);
  const [opensAt] = useState<YearMonth>(month);
  const calendar = useRef<CalendarMoves>(null);
  /* the month of the address as the history last told it, and the one this screen last put there: the calendar went to that one first, and may have gone on since */
  const address = useRef<YearMonth>(month);
  const wrote = useRef<YearMonth | undefined>(undefined);

  const chosen: LocalDate = search.d ?? todayOf();
  const goMonth = (target: YearMonth, replace = false) => {
    wrote.current = target;
    if (target === askedMonth()) return;
    void navigate({
      to: "/calendar",
      search: {
        ...(target === thisMonth ? {} : { m: target }),
        ...(search.d === undefined ? {} : { d: search.d }),
        ...(search.e === undefined ? {} : { e: search.e }),
      },
      replace,
    });
  };
  /* a month the address came to by itself (a back, a link, the tab pressed again): the calendar goes there. The history tells it, not a render: a back right after a press is over before the press is drawn */
  useEffect(
    () =>
      router.history.subscribe(({ location }) => {
        if (location.pathname !== "/calendar") return;
        const asked = monthAskedBy(router.parseLocation(location));
        if (asked === address.current) return;
        address.current = asked;
        if (asked === wrote.current) return;
        wrote.current = undefined;
        calendar.current?.show(asked);
      }),
    [router],
  );
  /* the address follows the month the person scrolled to once it stays the one named: a month that went by is not kept. An address that is on its way is waited for */
  const follow = useEffectEvent((): void => {
    if (askedMonth() === month) goMonth(shown, true);
  });
  useEffect(() => {
    if (shown === month) return undefined;
    const settled = window.setTimeout(() => follow(), 200);
    return () => window.clearTimeout(settled);
  }, [shown, month]);
  /* a press moves the calendar, which counts from the month it is on its way to, and the address is told */
  const step = (by: number): void => {
    const target = calendar.current?.step(by);
    if (target !== undefined) goMonth(target);
  };
  const go = (target: YearMonth): void => {
    calendar.current?.show(target);
    goMonth(target);
  };
  /* the day is a screen of the day tab: the cell that opened it is named first, so the focus is back on it when the person is */
  const openDay = (date: LocalDate) => {
    remember(`day:${date}`);
    setComing(false);
    openDayAnew(date);
    void navigate({ to: "/day/$date", params: { date } });
  };
  /* from 840px the day is chosen for the column beside the calendar and the tab stays; under it (and in 600 to 839px) the day opens in the day tab */
  const pressDay = (date: LocalDate) => {
    if (!beside) return openDay(date);
    if (date !== chosen) openDayAnew(date);
    void navigate({
      to: "/calendar",
      search: { ...(search.m === undefined ? {} : { m: search.m }), d: date },
      replace: true,
    });
  };
  /* the app bar was pressed for a photo that did not get on: the day beside the calendar turns to that photo's, and the calendar to its month when that is another. The day there now hears the request itself */
  const showPhotoDay = useEffectEvent((date: LocalDate): void => {
    const target = monthOf(date);
    if (date === chosen && search.e === undefined) return;
    openDayAnew(date);
    void navigate({
      to: "/calendar",
      search: { ...(target === thisMonth ? {} : { m: target }), d: date },
      replace: true,
    });
  });
  useEffect(
    () => (beside ? onPhotoPlaceAsked(({ date }) => showPhotoDay(date)) : undefined),
    [beside],
  );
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
      {/* the calendar takes the window between the head and the tabs by its frame, not by a height measured after it is drawn: the weeks have their tile at the first frame, and nothing is put again a frame later */}
      <main className="relative flex h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom))] flex-col two:h-auto two:min-h-0 two:flex-1">
        <AppBar
          title={<MonthTitle month={shown} />}
          titleLabel={formatMonthTitle(shown)}
          className="@container/bar"
          onTitle={() => setPicking(true)}
          actions={
            <div className="flex shrink-0 items-center">
              <Button
                variant="ghost"
                size="touch"
                aria-label={
                  nearest === undefined
                    ? m.calendar_upcoming_title()
                    : m.calendar_upcoming_nearest({ away: awayText(nearest.away) })
                }
                className="gap-1 px-2"
                onClick={() => setComing(true)}
              >
                {/* the words fold into the count when the head is short and the month's name is long (`2027년 7월`) */}
                <span
                  aria-hidden
                  className={isOtherYear(shown) ? "@max-[480px]/bar:hidden" : undefined}
                >
                  {m.calendar_upcoming_title()}
                </span>
                {/* the count's place is held from the first frame (`D-30` at the most, `오늘` as wide): the count that is read later fills it and pushes nothing over (D40) */}
                <span
                  aria-hidden
                  className="tabular min-w-[4ch] text-left text-caption font-bold text-primary-text"
                >
                  {nearest === undefined ? null : awayText(nearest.away)}
                </span>
              </Button>
              <MonthSteps away={shown !== thisMonth} onStep={step} onToday={() => go(thisMonth)} />
            </div>
          }
        />
        {/* its months scroll inside it, so the head stays */}
        <div className="flex min-h-0 flex-1 flex-col">
          <SuggestCard onPromote={actions.promoteMany} />
          <DayCalendar
            mode="day"
            fill
            ref={calendar}
            month={opensAt}
            selected={beside ? chosen : undefined}
            onSelect={pressDay}
            onVisibleMonth={setShown}
          />
        </div>
        <UpcomingSheet
          open={coming}
          onOpenChange={setComing}
          days={ordered.map(lineOf)}
          onReorder={order.reorder}
          onOpen={(line) => openDay(line.day)}
        />
        <MonthPicker
          open={picking}
          month={shown}
          onClose={() => setPicking(false)}
          onPick={(target) => {
            setPicking(false);
            go(target);
          }}
        />
      </main>
    </Columns>
  );
}
