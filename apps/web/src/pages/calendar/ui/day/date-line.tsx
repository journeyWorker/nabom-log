import type { ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { DaySummaryLine } from "../day-summary.tsx";

/**
 * The date line under the week: the date on one line, the door to the look back (`FaceSpot`, 44px), and under the date,
 * from the same left, the day's holiday and what was done of it, as wide as the line is. Where the line is 320px wide or
 * more the weather stands at the right of the date and the face at the right end, spanning both lines; in a narrower
 * column (the day beside the calendar) the weather has a line of its own under the summary, so the date keeps one line
 * and the summary is not under the weather. Which of the two it is depends on the width and nothing else, so what is read
 * later moves nothing. The weather's place is held whether or not there is anything in it.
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
  /** The door to the look back: its place is 44px at the right end. */
  readonly face: ReactNode;
  /** The day's weather, when it is read (a place of 88px by 32px is held for it). */
  readonly weather?: ReactNode;
  /** What stands at the right end of the summary's line: the way to choose the place of the weather, while none is chosen. */
  readonly pick?: ReactNode;
}) {
  return (
    <div className="@container shrink-0 px-page pt-1 pb-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @min-[20rem]:grid-cols-[minmax(0,1fr)_auto_auto]">
        <h2 className="col-start-1 row-start-1 truncate text-title font-bold">
          {formatFullDate(date)}
        </h2>
        <div className="col-start-2 row-start-1 self-center @min-[20rem]:col-start-3 @min-[20rem]:row-span-2">
          {face}
        </div>
        <div className="col-span-2 col-start-1 row-start-2 flex h-5 min-w-0 items-baseline @min-[20rem]:col-span-2">
          {/* the summary stands at the date's left and the holiday's name at the right end of the same line: each place is its own, so what is read later (the holidays, the plans) moves nothing that is already there (D40, C-635) */}
          {summary !== undefined && (
            <span className="min-w-0">
              <DaySummaryLine summary={summary} />
            </span>
          )}
          <p
            data-slot="holiday-name"
            className="ml-auto min-w-0 truncate pl-3 text-label font-medium text-holiday empty:hidden"
          >
            {holiday}
          </p>
          {pick}
        </div>
        <div
          data-slot="weather"
          aria-label={m.day_weather_slot()}
          className="col-span-2 col-start-1 row-start-3 flex h-8 shrink-0 items-center justify-end @min-[20rem]:col-span-1 @min-[20rem]:col-start-2 @min-[20rem]:row-start-1 @min-[20rem]:w-22"
        >
          {weather}
        </div>
      </div>
    </div>
  );
}
