import { animate, motion, useIsPresent, useMotionValue, type MotionValue } from "motion/react";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { EmotionFace, useEmotions, useMonthDays } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import {
  formatFullDate,
  monthOf,
  partsOf,
  todayOf,
  weekdayOf,
  weekdayShortLabel,
  weekStartOf,
  type LocalDate,
} from "~/shared/lib/dates.ts";
import { Pressable, StepperContent } from "~/shared/ui/index.ts";
import { useHolidays } from "~/entities/holiday/index.ts";
import { turnOfDrag, weekOf } from "../../model/week.ts";
import { DURATIONS, EASES, useAfterDrawn, useReducedMotion } from "~/shared/ui/motion/index.ts";

/** The way of a week back to its place. */
const HOME = { duration: DURATIONS.base, ease: EASES.enter } as const;

const otherWeek = (from: LocalDate, to: LocalDate): boolean =>
  weekStartOf(from) !== weekStartOf(to);

/** One day of the strip: 8px inside the edge above and below, so the chosen day's 2px ink line runs clear of the weekday and of the face. */
export const WEEK_DAY =
  "group flex min-w-target flex-col items-center justify-center gap-0.5 rounded-control py-2";

/**
 * What a day of the strip shows: its weekday over its date's round (today's green, a red day's number red, a Saturday's
 * blue) and the place of its face, held on every day so a face that is read moves nothing. The strip and the day's
 * first frame draw it alike.
 */
export function WeekDayFace({
  day,
  today,
  red,
  children,
}: {
  readonly day: LocalDate;
  readonly today: LocalDate;
  /** A Sunday or a public holiday. */
  readonly red: boolean;
  /** The day's face, when it has one. */
  readonly children?: ReactNode;
}) {
  const weekday = weekdayOf(day);
  return (
    <>
      <span className="text-caption font-medium text-muted-foreground">
        {weekdayShortLabel(weekday)}
      </span>
      <span
        className={cx(
          "tabular flex size-9 items-center justify-center rounded-full text-body font-medium transition-colors duration-100 ease-out motion-reduce:transition-none",
          day === today
            ? "bg-primary text-primary-foreground"
            : red
              ? "text-holiday"
              : weekday === 6 && "text-saturday",
        )}
      >
        {partsOf(day).day}
      </span>
      <span aria-hidden className="flex size-face-cell items-center justify-center">
        {children}
      </span>
    </>
  );
}

/**
 * One week under the finger. Each week has its own offset, so the one let go leaves from where the finger left it and the
 * one that comes begins with none of it.
 */
function WeekRow({
  still,
  onGrab,
  children,
}: {
  /** Reduced motion: it is not dragged. */
  readonly still: boolean;
  readonly onGrab: (event: ReactPointerEvent, x: MotionValue<number>) => void;
  readonly children: ReactNode;
}) {
  const x = useMotionValue(0);
  const present = useIsPresent();
  /* it leaves from where it is; asked for again before it had gone, it comes back to its place with the layer it is in */
  useLayoutEffect(() => {
    if (!present) x.stop();
    else if (x.get() !== 0) animate(x, 0, HOME);
  }, [present, x]);
  return (
    <motion.div
      style={{ x }}
      drag={still ? false : "x"}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.2}
      dragSnapToOrigin
      onPointerDownCapture={(event) => onGrab(event, x)}
      className="grid grid-cols-7 gap-[3px] px-0.5"
    >
      {children}
    </motion.div>
  );
}

/**
 * The seven days of the week the open day is in, from Sunday. A day is pressed to open it; the strip is dragged sideways
 * to the week before or after (let go short of 48px, or more up and down than sideways, and it springs back to the week it was), and the head's `‹ ›` do the
 * same without dragging. Another week comes in from the side it was turned to while the old one leaves by the other, as
 * the steps of the look back do (`StepperContent`, D154). Each day is a header: the weekday over its date's round. The open day is the tile's chosen face
 * (`selected-mark`), today's date a green round, and a red day (a Sunday or a public holiday) a red number.
 *
 * The days from today on are places a row is put on, as the days of the small month are (`data-place-day`, the dashed
 * line of `drop-over`, the row on the day with no time): a row of 언젠가 carried over one outlines it (`over`), and with a
 * to-do in hand (`onPlace`) the day is `12월 3일 목요일에 놓기` and a press puts it there instead of opening the day.
 */
export function WeekStrip({
  date: asked,
  turning,
  over,
  onPick,
  onStep,
  onPlace,
}: {
  readonly date: LocalDate;
  /** Another day was asked for and is not drawn yet. */
  readonly turning: boolean;
  /** The day a carried row is over. */
  readonly over?: LocalDate | undefined;
  readonly onPick: (date: LocalDate) => void;
  /** A drag across the strip turns a week before (`-1`) or after (`1`). */
  readonly onStep: (by: -1 | 1) => void;
  /** A to-do is in hand: a press on a day puts it there with no time. */
  readonly onPlace?: ((date: LocalDate) => void) | undefined;
}) {
  const reduce = useReducedMotion();
  /* another week is another day's page too: it turns once that is drawn */
  const date = useAfterDrawn(asked, otherWeek);
  const days = useMemo(() => weekOf(date), [date]);
  const first = days[0] ?? date;
  const last = days[6] ?? date;
  const holidays = useHolidays(monthOf(first)).byDay;
  const later = useHolidays(monthOf(last)).byDay;
  const emotions = useEmotions();
  const moods = useMonthDays(monthOf(first)).days;
  const laterMoods = useMonthDays(monthOf(last)).days;
  const today = todayOf();
  const start = useRef<{
    readonly id: number;
    readonly x: number;
    readonly y: number;
    readonly row: MotionValue<number>;
  }>(undefined);
  /** The week let go past the turn: it stands where the finger left it until the next one is drawn. Going home first, it would be seen to move the other way. */
  const held = useRef<{ readonly week: LocalDate; readonly row: MotionValue<number> }>(undefined);
  const hold = useEffectEvent((row: MotionValue<number>): void => {
    row.stop();
    held.current = { week: first, row };
  });
  const waits = turning || asked !== date;
  useEffect(() => {
    if (waits) return;
    const { week, row } = held.current ?? {};
    held.current = undefined;
    /* the turn was taken back before another week was drawn */
    if (week === first && row !== undefined) animate(row, 0, HOME);
  }, [waits, first]);
  const turnAfterSwipe = useEffectEvent((by: -1 | 1) => onStep(by));
  useEffect(() => {
    if (reduce) return undefined;
    /* Motion settles the strip; the release itself chooses the date, even when frames are late. */
    const release = (event: PointerEvent): void => {
      const from = start.current;
      if (from?.id !== event.pointerId) return;
      start.current = undefined;
      if (event.type !== "pointerup") return;
      const by = turnOfDrag({ x: event.clientX - from.x, y: event.clientY - from.y });
      if (by === 0) return;
      hold(from.row);
      turnAfterSwipe(by);
    };
    /* not in the capture phase, where Motion's own release is: its way home has begun by then, and is stopped */
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      start.current = undefined;
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [reduce]);
  return (
    <div role="group" aria-label={m.day_week_strip()} className="shrink-0 touch-pan-y">
      {/* a later week is a larger number: `20261227` */}
      <StepperContent step={first} at={Number(first.replaceAll("-", ""))}>
        <WeekRow
          still={reduce}
          onGrab={(event, row) => {
            if (!reduce && event.isPrimary && event.button === 0)
              start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, row };
          }}
        >
          {days.map((day) => {
            const weekday = weekdayOf(day);
            const red = weekday === 0 || holidays.has(day) || later.has(day);
            const chosen = day === date;
            const moodId = (moods.get(day) ?? laterMoods.get(day))?.mood;
            const emotion = moodId === undefined ? undefined : emotions.byId.get(moodId);
            /* a day gone by is no place for a to-do, as it is not in the small month (`min` is today) */
            const place = day >= today;
            const putting = place && onPlace !== undefined;
            return (
              <Pressable
                key={day}
                aria-label={
                  putting
                    ? m.plan_place_day({ date: formatFullDate(day) })
                    : emotion === undefined
                      ? formatFullDate(day)
                      : m.day_week_mood({ date: formatFullDate(day), name: emotion.name })
                }
                aria-current={chosen ? "date" : undefined}
                data-place-day={place ? day : undefined}
                data-drop-over={place && over === day ? "" : undefined}
                onClick={() => (putting ? onPlace(day) : onPick(day))}
                className={cx(
                  WEEK_DAY,
                  chosen && "selected-mark",
                  place && over === day && "drop-over",
                  putting && "hover:drop-over focus-visible:drop-over",
                )}
              >
                <WeekDayFace day={day} today={today} red={red}>
                  {emotion !== undefined && <EmotionFace emotion={emotion} size={20} decorative />}
                </WeekDayFace>
              </Pressable>
            );
          })}
        </WeekRow>
      </StepperContent>
    </div>
  );
}
