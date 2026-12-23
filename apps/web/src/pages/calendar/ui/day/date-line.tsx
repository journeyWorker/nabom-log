import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatFullDate, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import type { DayView } from "~/shared/prefs/index.ts";
import { Segmented } from "~/shared/ui/index.ts";
import { DURATIONS, EASES, Fade, useReducedMotion } from "~/shared/ui/motion/index.ts";
import type { PlanNow } from "../../model/plan-now.ts";
import { DaySummaryLine } from "../day-summary.tsx";

const VIEWS: ReadonlyArray<{ readonly value: DayView; readonly label: string }> = [
  { value: "list", label: m.day_view_list() },
  { value: "timetable", label: m.day_view_timetable() },
];

/** The place of the choice of the view: two choices of 44px on the band of a `Segmented` (52px tall), at the right end. */
const VIEW_PLACE = "h-13 w-34 shrink-0";

/**
 * The date line under the week, the same at every width: the date on one line with the door to the look back
 * (`FaceSpot`: the day's face and `돌아보기`) at the right end; under it what was done of the day, what today is at
 * (`plan`) and its holiday on one line; and under that the weather's own line (with the way to choose the place
 * of the weather when none is chosen) with the choice of how the day is shown (`목록`, `시간표`, D100) at its right end,
 * which is about the whole day as the date is. The weather is not beside the door, so nothing there reads as the door's
 * own. The places are held whether or not there is anything in them, so what is read later moves nothing; the choice is
 * held too while the day is being opened (`view` not given: the app's first frame), empty, so it comes where its place
 * was and nothing stands there for a moment before it.
 */
export function DateLine({
  date,
  holiday,
  summary,
  plan,
  face,
  weather,
  pick,
  view,
  onView,
}: {
  readonly date: LocalDate;
  readonly holiday: string | undefined;
  /** What was done of the day; `undefined` while it is not read or there is nothing to count. */
  readonly summary: DaySummary | undefined;
  /** What today is at (`지금 독서 모임`), after what was done of the day; none on another day. */
  readonly plan?: PlanNow | undefined;
  /** The door to the look back: its place is 44px tall at the right end. */
  readonly face: ReactNode;
  /** The day's weather, when it is read (its own line of 24px is held for it). */
  readonly weather?: ReactNode;
  /** What stands at the left of the weather's line: the way to choose the place of the weather, while none is chosen. */
  readonly pick?: ReactNode;
  /** How the day is shown; left out while the day is being opened (its place is held, empty). */
  readonly view?: DayView;
  readonly onView?: (view: DayView) => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="shrink-0 px-margin pt-1 pb-2">
      <div className="flex items-center justify-between gap-3">
        {/* the focus comes here from the head's name, which is no button once the date is seen */}
        <h2 tabIndex={-1} className="min-w-0 truncate text-title font-bold outline-none">
          {formatFullDate(date)}
        </h2>
        {/* the date is the frame's and stands; the places beside and under it are the day's body and come with it (`data-arrive`) */}
        <div data-arrive className="flex shrink-0">
          {face}
        </div>
      </div>
      <div data-arrive className="flex h-5 min-w-0 items-baseline">
        {/* the summary stands at the date's left and the holiday's name at the right end of the same line: each place is its own, so what is read later (the holidays, the plans) moves nothing that is already there (D40, C-635) */}
        <Fade
          face={summary !== undefined && date}
          className={cx("[&>[inert]]:w-max", plan === undefined ? "min-w-0" : "shrink-0")}
        >
          {summary !== undefined && (
            <DaySummaryLine summary={summary} ahead={date > todayOf()} brief={plan !== undefined} />
          )}
        </Fade>
        {/* words of the line and not a pill: it is read, not pressed. It has what the others leave of the line and is cut there, so a plan that begins or ends moves nothing (D40) */}
        {summary !== undefined && plan !== undefined && (
          <p
            data-slot="plan-now"
            className="ml-2 min-w-0 flex-1 truncate text-caption font-medium text-foreground"
          >
            {(plan.kind === "now" ? m.day_plan_now : m.day_plan_next)({ title: plan.title })}
          </p>
        )}
        <p
          key={date}
          data-slot="holiday-name"
          className="ml-auto min-w-0 truncate pl-3 text-label font-medium text-holiday empty:hidden"
        >
          <AnimatePresence initial={false}>
            {holiday !== undefined && (
              <motion.span
                key={holiday}
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: { duration: DURATIONS.base, ease: EASES.enter },
                }}
                exit={{
                  opacity: 0,
                  transition: {
                    duration: reduce ? DURATIONS.instant : DURATIONS.fast,
                    ease: EASES.exit,
                  },
                }}
              >
                {holiday}
              </motion.span>
            )}
          </AnimatePresence>
        </p>
      </div>
      <div data-arrive className="mt-1 flex items-center gap-3">
        {/* the weather's line holds its own height beside the choice; the weather has no width of its own while it is nothing, so the way to choose the place of it begins where the summary and the date do (C-656) */}
        <div className="flex h-6 min-w-0 flex-1 items-center">
          <div
            data-slot="weather"
            aria-label={m.day_weather_slot()}
            className="flex h-6 min-w-0 items-center empty:hidden"
          >
            {weather}
          </div>
          {pick}
        </div>
        <Fade face={view !== undefined && onView !== undefined && "control"} className={VIEW_PLACE}>
          {view !== undefined && onView !== undefined && (
            <Segmented
              options={VIEWS}
              value={view}
              onValueChange={onView}
              aria-label={m.day_view_label()}
              className={VIEW_PLACE}
            />
          )}
        </Fade>
      </div>
    </div>
  );
}
