import { useState } from "react";
import { hasPlanCounts, useMonthInsight, type PlanCounts } from "~/entities/insight/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { Button } from "~/shared/ui/index.ts";
import { useMonthNumbers } from "../model/month-summary.ts";
import { MonthPageLayer } from "./month-page.tsx";

type Done = ReturnType<typeof useMonthNumbers>["doneStickers"];

/** The button and the page it opens. */
function PageEntry({
  month,
  counts,
  doneStickers,
}: {
  readonly month: YearMonth;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="touch" onClick={() => setOpen(true)}>
        {m.growth_month_page_open()}
      </Button>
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
  counts,
  doneStickers,
}: {
  readonly month: YearMonth;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
}) {
  const { insight } = useMonthInsight(month, ["moods", "photos", "moments"]);
  const kept =
    insight !== undefined &&
    (insight.topMood !== undefined ||
      (insight.photos ?? []).length > 0 ||
      (insight.moments ?? []).length > 0);
  if (!kept) return null;
  return <PageEntry month={month} counts={counts} doneStickers={doneStickers} />;
}

/**
 * `이 달의 한 장` is the head of the album's month (it was a line under the calendar): the way into the page of a month that
 * is over, one place at the left under the head. This month has none, and a month that has nothing to show has none.
 */
export function MonthPageDoor({ month }: { readonly month: YearMonth }) {
  const { numbers, doneStickers } = useMonthNumbers(month);
  if (numbers === undefined || month >= monthOf(todayOf())) return null;
  return (
    <div className="flex justify-start px-page">
      {hasPlanCounts(numbers) ? (
        <PageEntry month={month} counts={numbers} doneStickers={doneStickers} />
      ) : (
        <RecordsOnly month={month} counts={numbers} doneStickers={doneStickers} />
      )}
    </div>
  );
}
