import type { ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { DaySummaryLine } from "../day-summary.tsx";

/**
 * The date line under the week: the date, the day's holiday and what was done of it, the place of the weather and the
 * door to the look back (`FaceSpot`). The weather's place is held whether or not there is anything in it (it is drawn
 * when the weather is read), so what is put in it moves nothing.
 */
export function DateLine({
  date,
  holiday,
  summary,
  face,
  weather,
}: {
  readonly date: LocalDate;
  readonly holiday: string | undefined;
  /** What was done of the day; `undefined` while it is not read or there is nothing to count. */
  readonly summary: DaySummary | undefined;
  /** The door to the look back: its place is 44px at the right end. */
  readonly face: ReactNode;
  /** The day's weather, when it is read (a place of 88px by 32px is held for it). */
  readonly weather?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 px-page pt-1 pb-2">
      <div className="min-w-0 flex-1">
        <h2 className="text-title font-bold">{formatFullDate(date)}</h2>
        <div className="flex h-5 min-w-0 items-baseline gap-3">
          {/* the day's holiday name has its line from the first frame (empty on a day that is none), so the read of the holidays moves nothing */}
          <p
            data-slot="holiday-name"
            className="min-w-0 truncate text-label font-medium text-holiday"
          >
            {holiday}
          </p>
          {summary !== undefined && (
            <span className="ml-auto shrink-0">
              <DaySummaryLine summary={summary} />
            </span>
          )}
        </div>
      </div>
      <div
        data-slot="weather"
        aria-label={m.day_weather_slot()}
        className="flex h-8 w-22 shrink-0 items-center justify-end"
      >
        {weather}
      </div>
      {face}
    </div>
  );
}
