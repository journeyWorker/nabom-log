import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useDayRecord } from "~/entities/day-record/index.ts";
import {
  blockOf,
  bonusOn,
  countedOn,
  firstSight,
  LABEL_LEAD,
  PASSED_LINE_PX,
  rowsOn,
  summarize,
  lengthPx,
  toPx,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { InstallGuide } from "~/features/install-guide/index.ts";
import { DayWeather, PickRegion, RainBands, WeatherLines } from "~/features/weather/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, monthOf, partsOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { Columns, ErrorState, useStaleMark } from "~/shared/ui/index.ts";
import { Follow } from "~/shared/ui/motion/index.ts";
import { entryIdOf } from "../model/address.ts";
import { useDayScroll } from "../model/use-day-scroll.ts";
import { useDayPlan } from "../model/use-day-plan.ts";
import { useEveningAsk } from "../model/use-evening-ask.ts";
import { useHolidays } from "~/entities/holiday/index.ts";
import { useMinutesNow } from "../model/use-now.ts";
import { stepWeek } from "../model/week.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { EntryDetailPage } from "./entry-detail.tsx";
import { DayAddLine } from "./day-add-line.tsx";
import { DateLine } from "./day/date-line.tsx";
import { DoneScene } from "./day/done-scene.tsx";
import { EveningAsk } from "./day/evening-ask.tsx";
import { FaceSpot } from "./day/face-spot.tsx";
import { TimeAxis } from "./day/time-axis.tsx";
import { PassedLine } from "./day/passed-line.tsx";
import { UntimedBand } from "./day/untimed-band.tsx";
import { WeekHead } from "./day/week-head.tsx";
import { WeekStrip } from "./day/week-strip.tsx";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { dayLines, RoutineStrip, useRoutineData } from "~/entities/routine/index.ts";
import { useSlideLength } from "../model/use-slide-length.ts";
import { useDayPlacing } from "../model/use-day-placing.ts";
import { useNamedEntries } from "../model/use-named-entries.ts";
import { HeldLine } from "./held-line.tsx";
import { SidePlace } from "./side-place.tsx";

/** What names the door to the look back, for the focus to come back to when the day is. */
const FACE_OPENER = "face-spot";

/** The days whose last plan was checked and the scene was drawn, while the app is open: the scene covers a day once. */
const scened = new Set<LocalDate>();

/**
 * The day tab: the day as its hours. The head names the week and steps it, the week's seven days are pressed to open one
 * (a face under a day that has its emotion), the date line holds the date, the place of the weather and the door to the
 * look back (the face spot; in the evening Ttottungi asks under it, once), the band of what has no time (the routines in
 * one line, the plans with no time, the line to write one) is over the axis, and the axis is the 24 hours with the day's
 * plans as blocks. A press on a free place of the axis puts a new block there and writes its title in it (D48). The emotion,
 * the line, the diary and the photos are not on this page: they are written in the look back (`/day/$date/review`), which
 * the face spot, the evening question and the scene of the day's last check open. The tab opens at today; a day chosen
 * on the calendar opens here too, so a day is the same screen from wherever it is reached.
 *
 * It is the same elements at every width (`Columns`): from 600px the column at its right is the place of what is put on
 * the day next (it holds nothing yet), and the axis keeps where it was scrolled through a fold and an unfold.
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
  const unsent = useUnsentAt(owner, "schedule", date, online);
  const routines = useRoutineData(monthOf(date));
  const holiday = useHolidays(monthOf(date)).byDay.get(date);
  const { result, lastSeen, unreachable, refetch } = useDayPlan(date, online);
  useStaleMark((lastSeen || !online) && result.status === "success");
  /* the routines say their own failure in their line; when nothing of the day can be read the date and the week are all there is, and the one error */
  const routinesUnread = routines.status === "error" || (routines.status === "pending" && !online);
  const nothingRead = unreachable && routinesUnread;
  const actions = useScheduleActions();
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [deferKey, setDeferKey] = useState<string | undefined>(undefined);
  const [scene, setScene] = useState<string | undefined>(undefined);
  const [added, setAdded] = useState(0);
  const dayRecord = useDayRecord(date);
  const written = dayRecord.record.mood !== undefined;
  const ask = useEveningAsk(date, { status: dayRecord.status, written });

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

  /* what Ttottungi says when the day's last plan is checked: the three of the same place by turns (by the day), and what was seen when some were postponed */
  const sceneText = (): string => {
    if (summary.postponed > 0)
      return m.day_done_mixed({ done: summary.done + 1, postponed: summary.postponed });
    const say = [m.day_done_all_a, m.day_done_all_b, m.day_done_all_c][partsOf(date).day % 3];
    return (say ?? m.day_done_all_a)({ total: summary.total });
  };
  const toggle = (entry: Entry): void => {
    void actions.toggle(entry);
    /* the last open plan of today was checked, by a press: the day is covered once */
    const open = countedOn(rows, date).filter((each) => each.state === "open");
    if (
      isToday &&
      entry.state === "open" &&
      open.length === 1 &&
      open[0] === entry &&
      !scened.has(date)
    ) {
      scened.add(date);
      setScene(sceneText());
    }
  };

  const placing = useDayPlacing(date);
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

  const routineLines = useMemo(
    () => (routines.status === "success" ? dayLines(routines.data, date) : []),
    [routines.status, routines.data, date],
  );
  /* the line over the axis counts as the date line does (D9): the same function, and a bonus sticker is in neither the total nor the done */
  const untimedDay = summarize(
    untimed.filter((entry) => !bonus.includes(entry)),
    [],
  );
  const doneRoutines = routineLines.filter((line) => line.sticker !== undefined).length;
  const foldedParts = [
    ...(routineLines.length > 0
      ? [m.day_fold_routines({ done: doneRoutines, total: routineLines.length })]
      : []),
    ...(untimedDay.total > 0
      ? [m.day_fold_untimed({ done: untimedDay.done, total: untimedDay.total })]
      : []),
  ];

  const week = <WeekHead date={date} today={today} onGo={goTo} />;

  const Frame = embedded ? "section" : "main";
  const body = (
    <Frame
      aria-label={formatFullDate(date)}
      className={
        embedded
          ? "relative flex h-full min-h-0 flex-1 flex-col"
          : "relative flex h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom))] flex-col two:h-auto two:min-h-0 two:flex-1"
      }
    >
      <div inert={scene !== undefined} className="flex min-h-0 flex-1 flex-col">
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
          face={<FaceSpot date={date} onPress={openReview} />}
          weather={<DayWeather date={date} />}
          pick={<PickRegion />}
        />
        <WeatherLines date={date} entries={rows} />
        <HeldLine item={placing.held[0]} onCancel={() => placing.setHeld([])} />
        <EveningAsk state={ask.state} onWrite={openReview} onSkip={ask.skip} />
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
              text={foldedParts.length > 0 ? foldedParts.join(" · ") : m.day_fold_empty()}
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
                <RoutineStrip
                  date={date}
                  online={online}
                  onManage={() => void navigate({ to: "/routines" })}
                  onRest={() =>
                    void navigate({ to: "/routines/rest", search: { routine: undefined } })
                  }
                  onMake={() => void navigate({ to: "/routines/new" })}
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
          )}
          {/* room under the last hour, so that every hour (the late ones too) can be scrolled to the top of the day, under the line over the axis */}
          {!unreachable && (
            <div
              aria-hidden
              data-slot="axis-runway"
              style={{ height: `calc(100% - ${PASSED_LINE_PX + LABEL_LEAD + lengthPx(60)}px)` }}
            />
          )}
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
        </div>
      </div>
      {scene !== undefined && (
        <DoneScene
          text={scene}
          written={written}
          onWrite={() => {
            setScene(undefined);
            openReview();
          }}
          onClose={() => setScene(undefined)}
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
