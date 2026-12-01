import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { useDayRecord } from "~/entities/day-record/index.ts";
import {
  countedOn,
  firstSight,
  LABEL_LEAD,
  PASSED_LINE_PX,
  summarize,
  lengthPx,
  toPx,
  useListOrder,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { dayList, reorderPart } from "@nabom/domain";
import { InstallGuide } from "~/features/install-guide/index.ts";
import { DayWeather, PickRegion, RainBands, WeatherLines } from "~/features/weather/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { useKeyboardUp } from "~/shared/lib/window/index.ts";
import { Columns, ErrorState, useStaleMark } from "~/shared/ui/index.ts";
import { Collapse, Follow } from "~/shared/ui/motion/index.ts";
import { entryIdOf } from "../model/address.ts";
import { useDayScroll } from "../model/use-day-scroll.ts";
import { useDayLines } from "../model/use-day-lines.ts";
import { useDayPlan } from "../model/use-day-plan.ts";
import { doneSceneText, useDoneScene } from "../model/use-done-scene.ts";
import { useEveningAsk } from "../model/use-evening-ask.ts";
import { useHolidays } from "~/entities/holiday/index.ts";
import { useMinutesNow } from "../model/use-now.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { EntryDetailPage } from "./entry-detail.tsx";
import { DayAddLine } from "./day-add-line.tsx";
import { DateLine } from "./day/date-line.tsx";
import { DoneScene } from "./day/done-scene.tsx";
import { DayList } from "./day/day-list.tsx";
import { EveningAsk, useAskRoom } from "./day/evening-ask.tsx";
import { NextDay } from "./day/next-day.tsx";
import { FaceSpot } from "./day/face-spot.tsx";
import { TimeAxis } from "./day/time-axis.tsx";
import { PassedLine } from "./day/passed-line.tsx";
import { UntimedBand } from "./day/untimed-band.tsx";
import { WeekHead } from "./day/week-head.tsx";
import { WeekStrip } from "./day/week-strip.tsx";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { RoutineStrip, useRoutineData } from "~/entities/routine/index.ts";
import { useSlideLength } from "../model/use-slide-length.ts";
import { useDayPlacing } from "../model/use-day-placing.ts";
import { useNamedEntries } from "../model/use-named-entries.ts";
import { HeldLine } from "./held-line.tsx";
import { SidePlace } from "./side-place.tsx";
import { DAY_FRAME } from "./day-pending.tsx";

/** What names the door to the look back, for the focus to come back to when the day is. */
const FACE_OPENER = "face-spot";

/** A window the soft keyboard leaves lower than this has no room for the head of the day and a line: the head folds while it is up. */
const TOO_LOW_TO_TYPE = 480;

/** What a list of the day is given while its plans or its order are not read: no row, so none is put there to be moved when the order comes. */
const NO_ROWS: ReadonlyArray<Entry> = [];

/**
 * The day tab. The head names the week and steps it, the week's seven days are pressed to open one (a face under a day
 * that has its emotion), and the date line holds the date, the place of the weather, the door to the look back (the face
 * spot; in the evening Ttottungi asks under it, once) and the choice of the view (D100), which the device keeps. Under
 * them is the day in that view, and a change of the view changes that alone. `목록`, the first: the routines in one line,
 * every row of the day in the order it was written (a plan at a time with its time under its title), and the line to
 * write one. `시간표`: the band of what has no time (the routines, the plans with no time, the line to write one) over
 * the axis, the 24 hours with the day's plans as blocks, where a press on a free place puts a new block there and writes
 * its title in it (D48). The emotion, the line, the diary and the photos are not on this page: they are written in the
 * look back (`/day/$date/review`), which the face spot, the evening question and the scene of the day's last check open.
 * The tab opens at today; a day chosen on the calendar opens here too, so a day is the same screen from wherever it is
 * reached.
 *
 * It is the same elements at every width (`Columns`): from 600px the column at its right is the place of what is put on
 * the day next, and the scroll keeps where it was through a fold and an unfold.
 */
export function DayPage({
  date,
  selected,
  embedded = false,
  onOpenEntry,
}: {
  readonly date: LocalDate;
  /** The day stands in the column beside the calendar: no head, install guide or week strip, and no column of its own. */
  readonly embedded?: boolean;
  /** The id of the row of the day that is open (`/day/$date/items/$id`): its page is the column at the right from 600px, the whole screen under it. */
  readonly selected?: string | undefined;
  /** Where a press on a block goes when the day is not a tab of its own (beside the calendar: the plan opens in the same column). */
  readonly onOpenEntry?: (entry: Entry) => void;
}) {
  const online = useOnline();
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "schedule", date);
  /* the band's routines and its plans are written in the same place of the day: what is said of their writes waiting is said once, in the place the band holds for it */
  const scheduleUnsent = useUnsentAt(owner, "schedule", date, online);
  const routineUnsent = useUnsentAt(owner, "routine", date, online);
  const routines = useRoutineData(monthOf(date));
  const holiday = useHolidays(monthOf(date)).byDay.get(date);
  const { result, lastSeen, unreachable, refetch } = useDayPlan(date, online);
  useStaleMark(lastSeen);
  /* the routines say their own failure in their line; when nothing of the day can be read the date and the week are all there is, and the one error */
  const routinesUnread = routines.status === "error" || (routines.status === "pending" && !online);
  const nothingRead = unreachable && routinesUnread;
  const actions = useScheduleActions();
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [deferKey, setDeferKey] = useState<string | undefined>(undefined);
  const [added, setAdded] = useState(0);
  const dayRecord = useDayRecord(date);
  const written = dayRecord.record.mood !== undefined;
  const ask = useEveningAsk(date, { status: dayRecord.status, written });

  /* the to-dos that hang on an event are named by it where they stand on a day (`생일 · 선물 고르기`) */
  const { entries: all, unplaced } = useNamedEntries(result.snapshot);
  const { rows, bonus, lines: asWritten, blocks, spans, untimed } = useDayLines(all, date);
  /* the day's order (D100): the list and the band are the rows in it, the ones it does not name after them as written */
  const order = useListOrder(dayList(date));
  /* the same rows are the same arrays from draw to draw: what is drawn from them is not drawn again for nothing */
  const lines = useMemo(() => order.arrange(asWritten, (entry) => entry.key), [order, asWritten]);
  const bandRows = useMemo(() => order.arrange(untimed, (entry) => entry.key), [order, untimed]);
  const summary = summarize(countedOn(rows, date), bonus);
  const deferred = lines.find((entry) => entry.key === deferKey);
  const scene = useDoneScene(date, lines);

  const today = todayOf();
  const isToday = date === today;
  const now = useMinutesNow(isToday);
  /* the day opens on the hour that holds its first sight: that hour's line, with its label whole, is what is put at the top */
  const first = toPx(Math.floor(firstSight(isToday, now, blocks) / 60) * 60);
  const dayRead = (result.status === "success" && (!result.placeholder || !online)) || unreachable;
  /* the day's rows are put in its lists once its own plans and its order are read (or cannot be): rows put there before would stand in the order they were written, under the place that is not seen yet, and the order that came would slide them (`Reorder.Item`) to their places in the frame the day is first seen (D40) */
  const read = dayRead && order.settled;
  /* each day is drawn once its own plans, its order and the routines are read (or cannot be): until then its place under the date line is empty, as the app's first frame has it (`DayPending`), and the reads land where nothing is seen yet, so nothing seen is moved by them (D40). Another day opened in the same page is drawn the same way: not from the day before's rows, nor in the written order before its own order comes */
  const settled = read && (routines.status !== "pending" || !online);
  const [drawnDay, setDrawnDay] = useState(settled ? date : undefined);
  if (settled && drawnDay !== date) setDrawnDay(date);
  const drawn = drawnDay === date;
  const slide = useSlideLength(lines, date, drawn && result.status === "success");
  const view = usePrefs((prefs) => prefs.dayView);
  const setView = usePrefs((prefs) => prefs.setDayView);
  const scroll = useDayScroll(date, view, dayRead && drawn, first, blocks.length === 0);
  const early = (entry: Entry): boolean => bonus.includes(entry) && entry.lastOn !== date;
  const defer = (entry: Entry): void => setDeferKey(entry.key);

  const toggle = (entry: Entry): void => {
    void actions.toggle(entry);
    /* the last open plan of today was checked, by a press: the day is covered once, after its sticker is seen to stick */
    const open = countedOn(rows, date).filter((each) => each.state === "open");
    if (isToday && entry.state === "open" && open.length === 1 && open[0] === entry)
      scene.cover(entry.key, doneSceneText(summary, date));
  };

  const placing = useDayPlacing(date, lines, () => setAdded((count) => count + 1));
  const [askRoom, setAskRoom] = useAskRoom();
  /* the keyboard was the person's doing: the week and its strip fold away in 200ms for the line that is written in a low window, and come back with it */
  const headFolded = useKeyboardUp() && window.innerHeight < TOO_LOW_TO_TYPE;
  /* the page is a screen of its own: the opener is named first, so the focus is back on it when the day is */
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    /* another row opened while one is open takes its place: the way back is the day, not the row before */
    void navigate(selected === undefined ? to : { ...to, replace: true });
  };
  const openEntry = (entry: Entry): void =>
    onOpenEntry !== undefined
      ? onOpenEntry(entry)
      : open(
          { to: "/day/$date/items/$id", params: { date: entry.on, id: entryIdOf(entry) } },
          entry.key,
        );
  const openReview = (): void => {
    remember(FACE_OPENER);
    void navigate({ to: "/day/$date/review", params: { date } });
  };
  const goTo = (target: LocalDate): void =>
    void navigate(
      target === today
        ? { to: "/day", replace: true }
        : { to: "/day/$date", params: { date: target }, replace: true },
    );

  const week = <WeekHead date={date} today={today} onGo={goTo} />;

  const routineStrip = (
    <RoutineStrip
      date={date}
      online={online}
      onManage={() => void navigate({ to: "/routines" })}
      onRest={() => void navigate({ to: "/routines/rest", search: { routine: undefined } })}
      onMake={() => void navigate({ to: "/routines/new" })}
    />
  );
  const foot = (
    <Follow slides={slide.slides} turn={slide.turn}>
      {result.status === "success" && (
        <>
          <DayAddLine
            date={date}
            rows={lines.length}
            onAdded={() => setAdded((count) => count + 1)}
          />
          {/* the place of what is said of the writes waiting (the plans' and the routines') is held under the line: saying it moves nothing */}
          <div className="flex h-5">
            <UnsentMark show={scheduleUnsent || routineUnsent} />
          </div>
          <RefusalLines messages={reasons} />
        </>
      )}
    </Follow>
  );
  /* `시간표`: the band of what has no time over the axis, and the line that stands over the axis once the band is gone by */
  const timetable = (
    <>
      {scroll.passed && (
        <PassedLine
          date={date}
          routines={routines}
          rows={bandRows.filter((entry) => !bonus.includes(entry))}
          onPress={scroll.toBand}
        />
      )}
      {!nothingRead && (
        <UntimedBand
          ref={scroll.band}
          date={date}
          spans={spans}
          rows={read ? bandRows : NO_ROWS}
          bonus={early}
          added={added}
          onToggle={toggle}
          onOpen={openEntry}
          onDefer={defer}
          onReorder={(keys) =>
            order.reorder(
              reorderPart(
                lines.map((entry) => entry.key),
                keys,
              ),
            )
          }
          routines={routineStrip}
          foot={foot}
          ending={placing.end.show}
          onPlaceEnd={placing.end.onPlace}
        />
      )}
      {!unreachable && (
        <>
          <TimeAxis
            date={date}
            blocks={blocks}
            now={isToday ? now : undefined}
            empty={result.status === "success" && lines.length === 0}
            {...placing.axis}
            rain={<RainBands date={date} />}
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
          <NextDay date={date} onGo={goTo} />
          {/* room under the last hour, so that every hour (the late ones too) can be scrolled to the top of the day, under the line over the axis */}
          <div
            aria-hidden
            data-slot="axis-runway"
            style={{ height: `calc(100% - ${PASSED_LINE_PX + LABEL_LEAD + lengthPx(60)}px)` }}
          />
        </>
      )}
    </>
  );

  const Frame = embedded ? "section" : "main";
  const body = (
    <Frame
      aria-label={formatFullDate(date)}
      className={embedded ? "relative flex h-full min-h-0 flex-1 flex-col" : DAY_FRAME}
    >
      <div inert={scene.text !== undefined} className="relative flex min-h-0 flex-1 flex-col">
        {!embedded && (
          <Collapse show={!headFolded} opens={0.2} closes={0.2}>
            {week}
            {/* the first screen of the app offers the home screen, where it is closed with one press */}
            <InstallGuide className="shrink-0 px-page pt-2" />
            <WeekStrip date={date} onPick={goTo} {...placing.days} />
          </Collapse>
        )}
        <DateLine
          date={date}
          holiday={holiday}
          summary={result.status === "success" && lines.length > 0 ? summary : undefined}
          face={<FaceSpot date={date} onPress={openReview} />}
          weather={<DayWeather date={date} />}
          pick={<PickRegion />}
          view={view}
          onView={setView}
        />
        <WeatherLines date={date} entries={rows} />
        <EveningAsk state={ask.state} onWrite={openReview} onSkip={ask.skip} onCover={setAskRoom} />
        <motion.div
          ref={scroll.ref}
          layoutScroll /* motion measures what moves into place in here inside this scroll (the rows, the line that adds) */
          data-slot="day-scroll"
          aria-busy={!drawn}
          onScroll={scroll.onScroll}
          onPointerDown={scroll.gesture}
          onTouchMove={scroll.gesture}
          onWheel={scroll.gesture}
          onKeyDown={scroll.gesture}
          style={askRoom}
          data-receiving={placing.receiving ? "" : undefined}
          className={`relative min-h-0 flex-1 overflow-y-auto data-receiving:**:pointer-events-none overscroll-contain [overflow-anchor:none] ${drawn ? "" : "invisible"}`}
        >
          {view === "list"
            ? !nothingRead && (
                <DayList
                  ref={scroll.band}
                  rows={read ? lines : NO_ROWS}
                  bonus={early}
                  routines={routineStrip}
                  foot={foot}
                  onToggle={toggle}
                  onOpen={openEntry}
                  onDefer={defer}
                  onReorder={order.reorder}
                  ending={placing.end.show}
                  onPlaceEnd={placing.end.onPlace}
                />
              )
            : timetable}
          {unreachable && (
            <div className="px-page">
              <ErrorState
                title={m.errors_load_title()}
                detail={m.errors_load_detail()}
                exit={{
                  label: m.day_reload(),
                  onClick: () => {
                    refetch();
                    if (routinesUnread) routines.refetch();
                  },
                }}
              />
            </div>
          )}
        </motion.div>
      </div>
      {/* at the foot of the day, outside what the evening question floats over: opening it moves no row of the day (D40) */}
      <HeldLine item={placing.held[0]} onCancel={() => placing.setHeld([])} />
      {scene.text !== undefined && (
        <DoneScene
          text={scene.text}
          written={written}
          onWrite={() => {
            scene.close();
            openReview();
          }}
          onClose={scene.close}
        />
      )}
      <DeferSheet
        target={deferred === undefined ? undefined : { title: deferred.title, on: deferred.on }}
        onClose={() => setDeferKey(undefined)}
        onChoose={(to) => {
          setDeferKey(undefined);
          if (deferred !== undefined) void actions.postpone(deferred, to);
        }}
      />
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
            someday={unplaced.someday}
            failed={unplaced.isError}
            onRetry={unplaced.retry}
          />
        ) : (
          <EntryDetailPage
            key={selected}
            date={date}
            id={selected}
            heldId={placing.side.heldId}
            onHold={placing.side.onHold}
          />
        )
      }
    >
      {body}
    </Columns>
  );
}
