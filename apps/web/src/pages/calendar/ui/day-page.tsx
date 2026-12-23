import { useLayoutEffect, useMemo, useState } from "react";
import { useDayRecord } from "~/entities/day-record/index.ts";
import {
  countedOn,
  firstSight,
  summarize,
  toPx,
  useListOrder,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { dayList, reorderPart } from "@nabom/domain";
import { RainBands } from "~/features/weather/index.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { Columns, useStaleMark } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { planNow } from "../model/plan-now.ts";
import { useDayDoors } from "../model/use-day-doors.ts";
import { useDayArrangement } from "../model/use-day-arrangement.ts";
import { useDayScroll } from "../model/use-day-scroll.ts";
import { useDayLines } from "../model/use-day-lines.ts";
import { useDayPlan } from "../model/use-day-plan.ts";
import { doneSceneText, useDoneScene } from "../model/use-done-scene.ts";
import { useEveningAsk } from "../model/use-evening-ask.ts";
import { useHolidays } from "~/entities/holiday/index.ts";
import { useMinutesNow } from "../model/use-now.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { DayBoxes } from "./day/day-boxes.tsx";
import { DayFoot } from "./day/day-foot.tsx";
import { DayHead, DayWeek } from "./day/day-head.tsx";
import { DoneScene } from "./day/done-scene.tsx";
import { DayList } from "./day/day-list.tsx";
import { DayOver } from "./day/day-over.tsx";
import { DaySide } from "./day-side.tsx";
import { DayTail, DayUnread } from "./day/day-tail.tsx";
import { EveningCard, useAskRoom } from "./day/evening-ask.tsx";
import { StandingFace, useStandingFace } from "./day/standing-face.tsx";
import { TimeAxis } from "./day/time-axis.tsx";
import { FoldedLine, PassedLine } from "./day/passed-line.tsx";
import { UntimedBand } from "./day/untimed-band.tsx";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { RoutineStrip, useRoutineData } from "~/entities/routine/index.ts";
import { useSlideLength } from "../model/use-slide-length.ts";
import { useDayPlacing } from "../model/use-day-placing.ts";
import { useFocusKept } from "../model/use-focus-kept.ts";
import { useDayTurn } from "../model/use-day-turn.ts";
import { useNamedEntries } from "../model/use-named-entries.ts";
import { HeldLine } from "./held-line.tsx";
import { DAY_FRAME } from "./day-pending.tsx";

/** What a list of the day is given while its plans or its order are not read: no row, so none is put there to be moved when the order comes. */
const NO_ROWS: ReadonlyArray<Entry> = [];

/** The face that leaves is seen while the day that comes is read, and its rows stand in it: the scroll that goes to another place is no move of theirs, which their own slides (`Follow`, `Reorder.Item`) would make of it. */
const LEAVES =
  "[&>[inert]]:visible [&>[data-fade-leaving]_:is(li,[data-slot=follow])]:transform-none!";

/**
 * The day tab. The head names the week and steps it, the week's seven days are pressed to open one (a face under a day
 * that has its emotion), and the date line holds the date, the place of the weather, the door to the look back (the face
 * spot; in the evening the squirrel asks under it, once) and the choice of the view (D100), which the device keeps. Under
 * them is the day in that view, and a change of the view changes that alone. `목록`, the first: the routines in one line,
 * every row of the day in the order it was written (a plan at a time with its time under its title), and the line to
 * write one. `시간표`: the band of what has no time (the routines, the plans with no time, the line to write one) over
 * the axis, the 24 hours with the day's plans as blocks, where a press on a free place puts a new block there and writes
 * its title in it (D48). Photos can be added below the date; the face spot and the evening question open the look back.
 * The tab opens at today; a day chosen on the calendar opens here too, so a day is the same screen from wherever it is
 * reached.
 *
 * It is the same elements at every width (`Columns`, `DayBoxes`): from 600px the column at its right is the place of what
 * is put on the day next, and what stands first stays through a fold and an unfold. Under 600px everything under the head
 * is one scroll, from the week's days to the offer of the home screen, and the head names the day once the date has gone
 * by; from 840px the week's days stand too; between them the list or the hours scroll alone (`useDayArrangement`).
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
  const routines = useRoutineData(monthOf(date));
  const holiday = useHolidays(monthOf(date)).byDay.get(date);
  const { result, lastSeen, unreachable, refetch } = useDayPlan(date, online);
  useStaleMark(lastSeen);
  /* the routines say their own failure in their line; when nothing of the day can be read the date and the week are all there is, and the one error */
  const routinesUnread = routines.status === "error" || (routines.status === "pending" && !online);
  const nothingRead = unreachable && routinesUnread;
  const actions = useScheduleActions();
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
  /* the memo is the last of the list, which does not wait for it: its line is held (`DayMemo`). In the timetable it stands over the hours, so they are drawn once it is read too. Once read (or refused) it stays so: a retry does not take the day away */
  const recordRead = dayRecord.status !== "pending" || !online;
  const [recordDay, setRecordDay] = useState(recordRead ? date : undefined);
  if (recordRead && recordDay !== date) setRecordDay(date);
  const view = usePrefs((prefs) => prefs.dayView);
  const hours = view === "timetable";
  const drawn = drawnDay === date && (!hours || recordDay === date);
  const { turning, ...turn } = useDayTurn(date, today);
  const visible = drawn && !turning;
  const slide = useSlideLength(lines, date, drawn && result.status === "success");
  const setView = usePrefs((prefs) => prefs.setDayView);
  const arrangement = useDayArrangement(embedded);
  /* what the one scroll brings (the plan of now, the pictures, the places, the fade at the foot): everywhere but on a day of its own from 600 to 839px */
  const fuller = embedded || arrangement !== "asIs";
  const placing = useDayPlacing(date, lines, () => setAdded((count) => count + 1));
  const scroll = useDayScroll({
    date,
    view,
    ready: dayRead && drawn,
    first,
    atBand: blocks.length === 0,
    arrangement,
    beside: embedded,
    filling: placing.coming,
  });
  /* a day that was drawn has its head on the screen from the press on, before the address (and `date`) is the next one's */
  const blank = hours && !scroll.headStands && !(drawn && turning);
  useFocusKept(scroll.boxes[blank ? arrangement : "asIs"], hours && !visible);
  const standing = useStandingFace(!visible && (turning || hours));
  const early = (entry: Entry): boolean => bonus.includes(entry) && entry.lastOn !== date;
  const defer = (entry: Entry): void => setDeferKey(entry.key);

  const toggle = (entry: Entry): void => {
    void actions.toggle(entry);
    /* the last open plan of today was checked, by a press: the day is covered once, after its sticker is seen to stick */
    const open = countedOn(rows, date).filter((each) => each.state === "open");
    if (isToday && entry.state === "open" && open.length === 1 && open[0] === entry)
      scene.cover(entry.key, doneSceneText(summary, date));
  };

  const [askRoom, setAskRoom] = useAskRoom();
  const { openBand } = scroll;
  useLayoutEffect(() => {
    if (placing.coming) openBand();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, as something is taken in hand
  }, [placing.coming]);
  const doors = useDayDoors({ date, replaces: selected !== undefined, onOpenEntry });

  const routineStrip = (
    <RoutineStrip
      date={date}
      online={online}
      onManage={doors.manageRoutines}
      onRest={doors.restRoutines}
      onMake={doors.makeRoutine}
    />
  );
  const foot = (
    <DayFoot
      date={date}
      online={online}
      read={result.status === "success"}
      rows={lines.length}
      slide={slide}
      onAdded={() => setAdded((count) => count + 1)}
      record={dayRecord}
    />
  );
  /* `시간표`: the band of what has no time over the axis, and the line that stands over the axis once the band is gone by, or under the head while the band is folded to it */
  const bandLine = {
    date,
    routines,
    known: drawn,
    memo: (dayRecord.record.memo ?? "").trim() !== "",
    rows: bandRows.filter((entry) => !bonus.includes(entry)),
    onPress: scroll.toBand,
  };
  const timetable = (
    <>
      {!nothingRead && scroll.fold === undefined && (
        <UntimedBand
          ref={scroll.band}
          date={date}
          spans={spans}
          rows={read ? bandRows : NO_ROWS}
          bonus={early}
          added={added}
          onToggle={toggle}
          onOpen={doors.openEntry}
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
        <TimeAxis
          date={date}
          blocks={blocks}
          now={isToday ? now : undefined}
          empty={result.status === "success" && lines.length === 0}
          {...placing.axis}
          rain={<RainBands date={date} />}
          onToggle={toggle}
          onOpen={doors.openEntry}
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
          <DayHead
            date={date}
            today={today}
            {...turn}
            arrangement={arrangement}
            datePassed={scroll.datePassed}
            scrolled={scroll.scrolled}
            onTop={() => {
              scroll.toTop();
              /* the name is no button once the date is seen: the focus goes on at the date it goes to */
              scroll.dateLine.current?.querySelector("h2")?.focus({ preventScroll: true });
            }}
          />
        )}
        <EveningCard
          state={ask.state}
          onWrite={doors.openReview}
          onSkip={ask.skip}
          onCover={setAskRoom}
        />
        <DayBoxes
          arrangement={arrangement}
          scroll={scroll}
          name={`${view} ${date}`}
          visible={visible}
          blank={blank}
          receiving={placing.receiving}
          room={askRoom}
          fades={fuller && !unreachable}
          week={
            embedded ? undefined : (
              <DayWeek date={date} {...turn} arrangement={arrangement} {...placing.days} />
            )
          }
          over={
            <DayOver
              dateLine={scroll.dateLine}
              date={date}
              today={today}
              fuller={fuller}
              stands={arrangement === "phone"}
              holiday={holiday}
              summary={result.status === "success" && lines.length > 0 ? summary : undefined}
              plan={fuller && isToday ? planNow(blocks, now) : undefined}
              rows={rows}
              asking={ask.state}
              onSkip={ask.skip}
              onReview={doors.openReview}
              onPhotosAsked={scroll.toPhotos}
              view={view}
              onView={(next) => {
                scroll.pressView(next);
                setView(next);
              }}
            />
          }
          line={scroll.fold !== undefined && <FoldedLine {...bandLine} />}
        >
          {hours && scroll.passed && <PassedLine {...bandLine} stands={arrangement !== "asIs"} />}
          <StandingFace {...standing}>
            <Fade
              face={turning ? false : `${date}:${unreachable ? "error" : view}`}
              ready={drawn}
              className={LEAVES}
            >
              {view === "list"
                ? !nothingRead && (
                    <DayList
                      rows={read ? lines : NO_ROWS}
                      bonus={early}
                      routines={routineStrip}
                      foot={foot}
                      onToggle={toggle}
                      onOpen={doors.openEntry}
                      onDefer={defer}
                      onReorder={order.reorder}
                      ending={placing.end.show}
                      onPlaceEnd={placing.end.onPlace}
                      place={fuller}
                    />
                  )
                : timetable}
              {unreachable && (
                <DayUnread
                  onReload={() => {
                    refetch();
                    if (routinesUnread) routines.refetch();
                  }}
                />
              )}
            </Fade>
          </StandingFace>
          <DayTail
            date={date}
            hours={hours && !unreachable}
            reaches={arrangement !== "asIs"}
            fades={fuller && !unreachable}
            known={recordDay === date}
            room={scroll.room}
            onGo={turn.onGo}
          />
        </DayBoxes>
      </div>
      {/* at the foot of the day, outside what the evening question floats over: opening it moves no row of the day (D40) */}
      <HeldLine item={placing.held[0]} onCancel={() => placing.setHeld([])} />
      {scene.text !== undefined && (
        <DoneScene
          text={scene.text}
          written={written}
          onWrite={() => {
            scene.close();
            doors.openReview();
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
      side={<DaySide date={date} selected={selected} unplaced={unplaced} placing={placing.side} />}
    >
      {body}
    </Columns>
  );
}
