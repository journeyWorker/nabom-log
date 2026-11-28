import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  bonusOn,
  countedOn,
  rowsOn,
  summarize,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { InstallGuide } from "~/features/install-guide/index.ts";
import { DayWeather, WeatherLines } from "~/features/weather/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import {
  Button,
  Columns,
  ErrorState,
  AppBar,
  IconButton,
  useStaleMark,
} from "~/shared/ui/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { Follow } from "~/shared/ui/motion/index.ts";
import { entryIdOf } from "../model/address.ts";
import { blockOf, firstSight, toPx } from "../model/day-axis.ts";
import { useDayScroll } from "../model/use-day-scroll.ts";
import { useDayPlan } from "../model/use-day-plan.ts";
import { useHolidays } from "../model/use-holidays.ts";
import { useMinutesNow } from "../model/use-now.ts";
import { formatWeekTitle, stepWeek } from "../model/week.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { EntryDetailPage } from "./entry-detail.tsx";
import { DayAddLine } from "./day-add-line.tsx";
import { DateLine } from "./day/date-line.tsx";
import { TimeAxis } from "./day/time-axis.tsx";
import { PassedLine } from "./day/passed-line.tsx";
import { UntimedBand } from "./day/untimed-band.tsx";
import { WeekStrip } from "./day/week-strip.tsx";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { dayLines, RoutineSection, useRoutineData } from "~/entities/routine/index.ts";
import { DayMood, PhotoDiary, useDayRecordFailure } from "~/entities/day-record/index.ts";
import { useSlideLength } from "../model/use-slide-length.ts";
import { useDayPlacing } from "../model/use-day-placing.ts";
import { useNamedEntries } from "../model/use-named-entries.ts";
import { HeldLine } from "./held-line.tsx";
import { SidePlace } from "./side-place.tsx";
import { TimeAdjustSheet } from "./time-adjust-sheet.tsx";

/**
 * The day tab: the day as its hours. The head names the week and steps it, the week's seven days are pressed to open one,
 * the date line holds the date and the places of the weather and the face, the band of what has no time (the routines,
 * the plans with no time, the line to write one) is over the axis, and the axis is the 24 hours with the day's plans as
 * blocks. A press on a free place of the axis puts a new block there and writes its title in it (D48). The tab opens at
 * today; a day chosen on the calendar opens here too, so a day is the same screen from wherever it is reached.
 *
 * `embedded` is the day in the column beside the calendar (from 600px): the same day with its date line, band and axis, and no
 * head, install guide or week strip (the calendar is the week). It is the same elements at every width (`Columns`): from 600px the column at its right is the place of what is put on
 * the day next (it holds nothing yet), and the axis keeps where it was scrolled through a fold and an unfold.
 */
export function DayPage({
  date,
  selected,
  embedded = false,
}: {
  readonly date: LocalDate;
  /** The day stands in the column beside the calendar: no head, install guide or week strip, and no column of its own. */
  readonly embedded?: boolean;
  /** The id of the row of the day that is open (`/day/$date/items/$id`): its page is the column at the right from 600px, the whole screen under it. */
  readonly selected?: string | undefined;
}) {
  const online = useOnline();
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "schedule", date);
  const unsent = useUnsentAt(owner, "schedule", date, online);
  const record = useDayRecordFailure(date, online);
  const routines = useRoutineData(monthOf(date));
  const holiday = useHolidays(monthOf(date)).byDay.get(date);
  const { result, lastSeen, unreachable, refetch } = useDayPlan(date, online);
  useStaleMark((lastSeen || !online) && result.status === "success");
  /* every read of the page that cannot be answered is said once, under the band: the sections leave their places empty */
  const routinesUnread = routines.status === "error" || (routines.status === "pending" && !online);
  const failed = unreachable || record.failed || routinesUnread;
  /* when nothing of the day can be read the date and the week are all there is, and the one error */
  const nothingRead = unreachable && record.failed && routinesUnread;
  const actions = useScheduleActions();
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [deferKey, setDeferKey] = useState<string | undefined>(undefined);
  const mood = useRef<HTMLDivElement>(null);
  const [added, setAdded] = useState(0);

  /* the to-dos that hang on an event are named by it where they stand on a day (`생일 · 선물 고르기`) */
  const { entries: all, unplaced } = useNamedEntries(result.snapshot);
  /* a plan over several days is a row on each of its days, and counts on its last */
  const rows = useMemo(() => rowsOn(all, date), [all, date]);
  const bonus = useMemo(() => bonusOn(all, date), [all, date]);
  const summary = summarize(countedOn(rows, date), bonus);
  const lines = useMemo(
    () => [...rows, ...bonus.filter((entry) => !rows.includes(entry))],
    [rows, bonus],
  );
  /* a plan at a time is a block of the axis; a postponed one is the trace it left (a row of the band), whatever its time */
  const blocks = useMemo(
    () =>
      lines.flatMap((entry) => {
        const block =
          entry.state === "postponed" || bonus.includes(entry) ? undefined : blockOf(entry);
        return block === undefined ? [] : [block];
      }),
    [lines, bonus],
  );
  const onBlocks = useMemo(() => new Set(blocks.map((block) => block.entry.key)), [blocks]);
  const spans = useMemo(
    () => lines.filter((entry) => entry.when?.kind === "span" && entry.state !== "postponed"),
    [lines],
  );
  const untimed = useMemo(
    () => lines.filter((entry) => !onBlocks.has(entry.key) && !spans.includes(entry)),
    [lines, onBlocks, spans],
  );
  const slides = useSlideLength(lines);
  const deferred = lines.find((entry) => entry.key === deferKey);

  const today = todayOf();
  const isToday = date === today;
  const now = useMinutesNow(isToday);
  /* the day opens on the hour that holds its first sight: that hour's line, with its label whole, is what is put at the top */
  const first = toPx(Math.floor(firstSight(isToday, now, blocks) / 60) * 60);
  const scroll = useDayScroll(date, result.status === "success" || unreachable, first);

  const toggle = (entry: Entry): void => void actions.toggle(entry);

  /* the to-dos in hand, the blocks whose time is set, and what is put on the day */
  const placing = useDayPlacing(date, lines);
  const { held, setHeld } = placing;
  /* the page is a screen of its own: the opener is named first, so the focus is back on it when the day is */
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    /* another row opened while one is open takes its place: the way back is the day, not the row before */
    void navigate(selected === undefined ? to : { ...to, replace: true });
  };
  const openEntry = (entry: Entry): void =>
    open(
      { to: "/day/$date/items/$id", params: { date: entry.on, id: entryIdOf(entry) } },
      entry.key,
    );
  const goTo = (target: LocalDate): void =>
    void navigate(
      target === today
        ? { to: "/day", replace: true }
        : { to: "/day/$date", params: { date: target }, replace: true },
    );

  const routineLines = useMemo(
    () => (routines.status === "success" ? dayLines(routines.data, date) : []),
    [routines.status, routines.data, date],
  );
  /* the line over the axis counts as the date line does (D9): the same function, and a bonus sticker is in neither the total nor the done */
  const untimedDay = summarize(
    untimed.filter((entry) => !bonus.includes(entry)),
    [],
  );
  const foldedParts = [
    ...(routineLines.length > 0
      ? [
          m.day_fold_routines({
            done: routineLines.filter((line) => line.sticker !== undefined).length,
            total: routineLines.length,
          }),
        ]
      : []),
    ...(untimedDay.total > 0
      ? [m.day_fold_untimed({ done: untimedDay.done, total: untimedDay.total })]
      : []),
  ];

  const week = (
    <AppBar
      title={formatWeekTitle(date)}
      compact
      actions={
        <div className="flex shrink-0 items-center">
          {!isToday && (
            <Button
              variant="ghost"
              size="touch"
              className="min-w-target px-2"
              onClick={() => goTo(today)}
            >
              {m.common_today()}
            </Button>
          )}
          <IconButton
            variant="ghost"
            label={m.day_week_prev()}
            onClick={() => goTo(stepWeek(date, -1))}
          >
            <IconChevronLeft size={24} />
          </IconButton>
          <IconButton
            variant="ghost"
            label={m.day_week_next()}
            onClick={() => goTo(stepWeek(date, 1))}
          >
            <IconChevronRight size={24} />
          </IconButton>
        </div>
      }
    />
  );

  const Frame = embedded ? "section" : "main";
  const body = (
    <Frame
      aria-label={formatFullDate(date)}
      className={
        embedded
          ? "flex h-full min-h-0 flex-1 flex-col"
          : "flex h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom))] flex-col two:h-auto two:min-h-0 two:flex-1"
      }
    >
      {!embedded && week}
      {/* the first screen of the app offers the home screen, where it is closed with one press */}
      {!embedded && <InstallGuide className="shrink-0 px-page pt-2" />}
      {!embedded && (
        <WeekStrip date={date} onPick={goTo} onStep={(by) => goTo(stepWeek(date, by))} />
      )}
      <DateLine
        date={date}
        holiday={holiday}
        summary={result.status === "success" && lines.length > 0 ? summary : undefined}
        onFace={() => mood.current?.scrollIntoView({ block: "start", behavior: "smooth" })}
        weather={<DayWeather date={date} />}
      />
      <WeatherLines date={date} entries={rows} />
      <HeldLine item={held[0]} onCancel={() => setHeld([])} />
      <div
        ref={scroll.ref}
        data-slot="day-scroll"
        onScroll={scroll.onScroll}
        onPointerDown={scroll.gesture}
        onTouchMove={scroll.gesture}
        onWheel={scroll.gesture}
        onKeyDown={scroll.gesture}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none]"
      >
        {scroll.passed && (
          <PassedLine
            text={foldedParts.length > 0 ? foldedParts.join(" · ") : m.day_fold_open()}
            onPress={scroll.toBand}
          />
        )}
        {!nothingRead && (
          <UntimedBand
            ref={scroll.band}
            date={date}
            spans={spans}
            rows={untimed}
            bonus={(entry) => bonus.includes(entry) && entry.lastOn !== date}
            slides={slides}
            added={added}
            onToggle={toggle}
            onOpen={openEntry}
            onDefer={(entry) => setDeferKey(entry.key)}
            routines={
              <RoutineSection
                date={date}
                online={online}
                onManage={() => void navigate({ to: "/routines" })}
                onOpen={(id) => void navigate({ to: "/routines/$id", params: { id } })}
                onAdd={() => void navigate({ to: "/routines/new" })}
              />
            }
            foot={
              <Follow slides={slides}>
                {result.status === "success" && (
                  <>
                    <DayAddLine
                      date={date}
                      rows={lines.length}
                      onAdded={() => setAdded((count) => count + 1)}
                    />
                    {/* the place of what is said of the writes waiting is held under the line: saying it moves nothing */}
                    <div className="flex h-5">
                      <UnsentMark show={unsent} />
                    </div>
                    <RefusalLines messages={reasons} />
                  </>
                )}
              </Follow>
            }
          />
        )}

        {!unreachable && (
          <TimeAxis
            blocks={blocks}
            now={isToday ? now : undefined}
            {...placing.axis}
            onToggle={toggle}
            onOpen={openEntry}
            onCreate={({ title, start, end }) =>
              actions.add({
                title,
                category: "appointment",
                on: date,
                when: { kind: "timed", start, end },
              })
            }
          />
        )}
        {!nothingRead && (
          <div ref={mood} className="flex flex-col px-page pb-6">
            <DayMood date={date} online={online} onManage={() => void navigate({ to: "/moods" })} />
            <PhotoDiary date={date} online={online} />
          </div>
        )}
        {failed && (
          <div className="px-page">
            <ErrorState
              title={m.errors_load_title()}
              detail={m.errors_load_detail()}
              exit={{
                label: m.day_reload(),
                onClick: () => {
                  if (unreachable) refetch();
                  record.retry();
                  if (routinesUnread) routines.refetch();
                },
              }}
            />
          </div>
        )}
      </div>
      <DeferSheet
        target={deferred === undefined ? undefined : { title: deferred.title, on: deferred.on }}
        onClose={() => setDeferKey(undefined)}
        onChoose={(to) => {
          setDeferKey(undefined);
          if (deferred !== undefined) void actions.postpone(deferred, to);
        }}
      />
      <TimeAdjustSheet {...placing.sheet} now={isToday ? now : undefined} />
    </Frame>
  );
  if (embedded) return body;
  return (
    <Columns
      sideOpen={selected !== undefined}
      side={
        selected === undefined ? (
          <SidePlace
            {...placing.side}
            groups={unplaced.groups}
            loose={unplaced.loose}
            failed={unplaced.isError}
            onRetry={unplaced.retry}
          />
        ) : (
          <EntryDetailPage
            key={selected}
            date={date}
            id={selected}
            heldId={held[0]?.id}
            onHold={setHeld}
          />
        )
      }
    >
      {body}
    </Columns>
  );
}
