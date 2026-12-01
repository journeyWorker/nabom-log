import { motion, useReducedMotion } from "motion/react";
import { useMemo, type ReactNode } from "react";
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
  type LocalDate,
} from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { useHolidays } from "~/entities/holiday/index.ts";
import { turnOfDrag, weekOf } from "../../model/week.ts";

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
 * The seven days of the week the open day is in, from Sunday. A day is pressed to open it; the strip is dragged sideways
 * to the week before or after (let go short of 48px, or more up and down than sideways, and it springs back to the week it was), and the head's `‹ ›` do the
 * same without dragging. Each day is a header: the weekday over its date's round. The open day is the tile's chosen face
 * (`selected-mark`), today's date a green round, and a red day (a Sunday or a public holiday) a red number.
 */
export function WeekStrip({
  date,
  onPick,
  onStep,
}: {
  readonly date: LocalDate;
  readonly onPick: (date: LocalDate) => void;
  readonly onStep: (by: -1 | 1) => void;
}) {
  const reduce = useReducedMotion() === true;
  const days = useMemo(() => weekOf(date), [date]);
  const first = days[0] ?? date;
  const last = days[6] ?? date;
  const holidays = useHolidays(monthOf(first)).byDay;
  const later = useHolidays(monthOf(last)).byDay;
  const emotions = useEmotions();
  const moods = useMonthDays(monthOf(first)).days;
  const laterMoods = useMonthDays(monthOf(last)).days;
  const today = todayOf();
  return (
    <motion.div
      role="group"
      aria-label={m.day_week_strip()}
      drag={reduce ? false : "x"}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.2}
      dragSnapToOrigin
      onDragEnd={(_event, info) => {
        const by = turnOfDrag(info.offset);
        if (by !== 0) onStep(by);
      }}
      className="grid shrink-0 touch-pan-y grid-cols-7 gap-[3px] overflow-x-auto px-0.5 [scrollbar-width:none]"
    >
      {days.map((day) => {
        const weekday = weekdayOf(day);
        const red = weekday === 0 || holidays.has(day) || later.has(day);
        const chosen = day === date;
        const moodId = (moods.get(day) ?? laterMoods.get(day))?.mood;
        const emotion = moodId === undefined ? undefined : emotions.byId.get(moodId);
        return (
          <Pressable
            key={day}
            aria-label={
              emotion === undefined
                ? formatFullDate(day)
                : m.day_week_mood({ date: formatFullDate(day), name: emotion.name })
            }
            aria-current={chosen ? "date" : undefined}
            onClick={() => onPick(day)}
            className={cx(WEEK_DAY, chosen && "selected-mark")}
          >
            <WeekDayFace day={day} today={today} red={red}>
              {emotion !== undefined && <EmotionFace emotion={emotion} size={20} decorative />}
            </WeekDayFace>
          </Pressable>
        );
      })}
    </motion.div>
  );
}
