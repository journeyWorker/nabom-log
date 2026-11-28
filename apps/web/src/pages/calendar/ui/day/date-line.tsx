import type { ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { DaySummaryLine } from "../day-summary.tsx";

/**
 * The date line under the week: the date, the day's holiday and what was done of it, the place of the weather and the
 * place of the face. The two places are held whether or not there is anything in them (the weather is drawn when the
 * weather is read, the face when a look back is written), so what is put in them moves nothing.
 */
export function DateLine({
  date,
  holiday,
  summary,
  onFace,
  weather,
}: {
  readonly date: LocalDate;
  readonly holiday: string | undefined;
  /** What was done of the day; `undefined` while it is not read or there is nothing to count. */
  readonly summary: DaySummary | undefined;
  /** The place of the day's face was pressed. */
  readonly onFace: () => void;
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
      <Pressable
        data-slot="face-slot"
        aria-label={m.day_face_slot()}
        onClick={onFace}
        className="flex size-target shrink-0 items-center justify-center rounded-full"
      >
        <span
          aria-hidden
          className="size-9 rounded-full border-2 border-dashed border-muted-foreground/50"
        />
      </Pressable>
    </div>
  );
}
