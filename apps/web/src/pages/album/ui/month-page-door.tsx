import { Fade } from "~/shared/ui/motion/index.ts";
import { useState } from "react";
import { PhotoThumb } from "~/entities/day-record/index.ts";
import {
  hasPlanCounts,
  PAGE_BLOCKS,
  type MomentsResult,
  type PlanCounts,
} from "~/entities/insight/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { Folder } from "~/shared/ui/index.ts";
import { useMonthNumbers } from "../model/month-summary.ts";
import { useHeldInsight } from "../model/use-held-photos.ts";
import { MonthPageLayer } from "./month-page.tsx";

type Done = ReturnType<typeof useMonthNumbers>["doneStickers"];

/** The month's photos the album has already read: the first three peek out of the folder, and how many there are. */
const photosOf = (
  moments: MomentsResult,
  month: YearMonth,
): { readonly first: ReadonlyArray<string>; readonly count: number } => {
  const cards = moments.months.find((each) => each.month === month)?.cards ?? [];
  return {
    first: cards.flatMap((card) => card.photos).slice(0, 3),
    count: cards.reduce((sum, card) => sum + card.photos.length + card.morePhotos, 0),
  };
};

/** The folder and the page it opens. */
function PageEntry({
  month,
  moments,
  counts,
  doneStickers,
}: {
  readonly month: YearMonth;
  readonly moments: MomentsResult;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
}) {
  const [open, setOpen] = useState(false);
  const { first, count } = photosOf(moments, month);
  return (
    <>
      <Folder
        label={m.growth_month_page_open()}
        count={count > 0 ? m.growth_month_page_photos({ count }) : undefined}
        papers={first.map((photo) => (
          <PhotoThumb key={photo} photoId={photo} size="fill" className="h-full rounded-none" />
        ))}
        onOpen={() => setOpen(true)}
      />
      <MonthPageLayer
        month={month}
        open={open}
        onClose={() => setOpen(false)}
        counts={counts}
        doneStickers={doneStickers}
      />
    </>
  );
}

/** A month with no plan to count has a page when it kept something else: an emotion, a photo or a diary. */
function RecordsOnly({
  month,
  moments,
  counts,
  doneStickers,
}: {
  readonly month: YearMonth;
  readonly moments: MomentsResult;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
}) {
  const { insight } = useHeldInsight(month, PAGE_BLOCKS);
  const kept =
    insight !== undefined &&
    (insight.topMood !== undefined ||
      (insight.photos ?? []).length > 0 ||
      (insight.moments ?? []).length > 0);
  return (
    <Fade face={kept && "records"}>
      <PageEntry month={month} moments={moments} counts={counts} doneStickers={doneStickers} />
    </Fade>
  );
}

/**
 * `이 달의 한 장` is the head of the album's month: the way into the page of a month that is over, Avara's `folder` at the
 * left under the head, with the month's photos peeking out and how many there are. This month has none, and a month
 * that has nothing to show has none.
 */
export function MonthPageDoor({
  month,
  moments,
}: {
  readonly month: YearMonth;
  readonly moments: MomentsResult;
}) {
  const { numbers, doneStickers } = useMonthNumbers(month);
  return (
    <Fade face={numbers !== undefined && month < monthOf(todayOf()) && month} fit>
      {numbers !== undefined && (
        <div className="flex justify-start px-margin">
          {hasPlanCounts(numbers) ? (
            <PageEntry
              month={month}
              moments={moments}
              counts={numbers}
              doneStickers={doneStickers}
            />
          ) : (
            <RecordsOnly
              month={month}
              moments={moments}
              counts={numbers}
              doneStickers={doneStickers}
            />
          )}
        </div>
      )}
    </Fade>
  );
}
