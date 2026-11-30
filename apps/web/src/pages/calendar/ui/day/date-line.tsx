import type { ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { DaySummaryLine } from "../day-summary.tsx";

/**
 * The date line under the week, in three lines that are the same at every width: the date on one line with the door to
 * the look back (`FaceSpot`: the day's face and `돌아보기`) at the right end, under it the day's holiday and what was done
 * of it, and under that the weather's own line, with the way to choose the place of the weather when none is chosen. The
 * weather is not beside the door, so nothing there reads as the door's own. The places are held whether or not there is
 * anything in them, so what is read later moves nothing.
 */
export function DateLine({
  date,
  holiday,
  summary,
  face,
  weather,
  pick,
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
}) {
  return (
    <div className="shrink-0 px-page pt-1 pb-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-title font-bold">{formatFullDate(date)}</h2>
        {face}
      </div>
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
  );
}
