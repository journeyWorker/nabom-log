import type { ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import type { DayView } from "~/shared/prefs/index.ts";
import { Segmented, Skeleton } from "~/shared/ui/index.ts";
import { DaySummaryLine } from "../day-summary.tsx";

const VIEWS: ReadonlyArray<{ readonly value: DayView; readonly label: string }> = [
  { value: "list", label: m.day_view_list() },
  { value: "timetable", label: m.day_view_timetable() },
];

/** The place of the choice of the view: two choices of 44px on the band of a `Segmented` (52px tall), at the right end. */
const VIEW_PLACE = "h-13 w-34 shrink-0";

/**
 * The date line under the week, the same at every width: the date on one line with the door to the look back
 * (`FaceSpot`: the day's face and `돌아보기`) at the right end; under it, at the left, what was done of the day with its
 * holiday and the weather's own line (with the way to choose the place of the weather when none is chosen), and at the
 * right end the choice of how the day is shown (`목록`, `시간표`, D100), which is about the whole day as the date is. The
 * weather is not beside the door, so nothing there reads as the door's own. The places are held whether or not there is
 * anything in them, so what is read later moves nothing; the choice is held too while the day is being opened (`view`
 * not given), so it comes where its place was.
 */
export function DateLine({
  date,
  holiday,
  summary,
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
  return (
    <div className="shrink-0 px-page pt-1 pb-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-title font-bold">{formatFullDate(date)}</h2>
        {face}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-5 min-w-0 items-baseline">
            {/* the summary stands at the date's left and the holiday's name at the right end of the same line: each place is its own, so what is read later (the holidays, the plans) moves nothing that is already there (D40, C-635) */}
            {summary !== undefined && (
              <span className="min-w-0">
                <DaySummaryLine key={date} summary={summary} />
              </span>
            )}
            <p
              data-slot="holiday-name"
              className="ml-auto min-w-0 truncate pl-3 text-label font-medium text-holiday empty:hidden"
            >
              {holiday}
            </p>
          </div>
          <div className="flex h-6 items-center">
            {/* the line's own height is held; the weather has no width of its own while it is nothing, so the way to choose the place of it begins where the summary and the date do (C-656) */}
            <div
              data-slot="weather"
              aria-label={m.day_weather_slot()}
              className="flex h-6 min-w-0 items-center empty:hidden"
            >
              {weather}
            </div>
            {pick}
          </div>
        </div>
        {view === undefined || onView === undefined ? (
          <Skeleton aria-hidden className={`${VIEW_PLACE} rounded-full`} />
        ) : (
          <Segmented
            options={VIEWS}
            value={view}
            onValueChange={onView}
            aria-label={m.day_view_label()}
            className={VIEW_PLACE}
          />
        )}
      </div>
    </div>
  );
}
