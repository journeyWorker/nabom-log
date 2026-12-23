import type { RefObject } from "react";
import type { DaySummary, Entry } from "~/entities/plan-item/index.ts";
import { DayWeather, PickRegion, WeatherLines } from "~/features/weather/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { DayView } from "~/shared/prefs/index.ts";
import type { PlanNow } from "../../model/plan-now.ts";
import type { EveningState } from "../../model/use-evening-ask.ts";
import { DateLine } from "./date-line.tsx";
import { DayPhotoRow } from "./day-photo-row.tsx";
import { EveningLine } from "./evening-ask.tsx";
import { FaceSpot } from "./face-spot.tsx";

/** What stands over the day's rows, the same in both views: the date line, the day's photos, and the lines of the weather and of the evening. */
export function DayOver({
  dateLine,
  date,
  today,
  fuller,
  stands,
  holiday,
  summary,
  plan,
  rows,
  asking,
  onSkip,
  onReview,
  onPhotosAsked,
  view,
  onView,
}: {
  readonly dateLine: RefObject<HTMLDivElement | null>;
  readonly date: LocalDate;
  readonly today: LocalDate;
  /** The day's pictures stand in the line of its photos. */
  readonly fuller: boolean;
  /** It scrolls with the line that is written: nothing of it folds for the keyboard. */
  readonly stands: boolean;
  readonly holiday: string | undefined;
  readonly summary: DaySummary | undefined;
  readonly plan: PlanNow | undefined;
  readonly rows: ReadonlyArray<Entry>;
  readonly asking: EveningState;
  readonly onSkip: () => void;
  readonly onReview: () => void;
  /** The app bar asked for a photo of this day: the scroll is to show the line of its photos. */
  readonly onPhotosAsked: () => void;
  readonly view: DayView;
  readonly onView: (view: DayView) => void;
}) {
  return (
    <>
      <div ref={dateLine}>
        <DateLine
          date={date}
          holiday={holiday}
          summary={summary}
          plan={plan}
          face={<FaceSpot date={date} aside={asking !== "off"} onPress={onReview} />}
          weather={<DayWeather date={date} />}
          pick={<PickRegion />}
          view={view}
          onView={onView}
        />
      </div>
      {date <= today && <DayPhotoRow date={date} thumbs={fuller} onAsked={onPhotosAsked} />}
      <WeatherLines date={date} entries={rows} />
      <EveningLine state={asking} stands={stands} onWrite={onReview} onSkip={onSkip} />
    </>
  );
}
