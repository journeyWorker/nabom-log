import { useState, type ReactNode } from "react";
import {
  hasPlanCounts,
  PlanCountLine,
  useMonthInsight,
  type PlanCounts,
} from "~/entities/insight/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { Button, ErrorState } from "~/shared/ui/index.ts";
import { useMonthNumbers } from "../model/month-summary.ts";
import { MonthPageLayer } from "./month-banner-page.tsx";

type Done = ReturnType<typeof useMonthNumbers>["doneStickers"];

/** The way into the month's page and the page itself. */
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

/**
 * A month with no plan to count has a page when it kept something else: an emotion, a photo or a diary (the page shows
 * the top mood and the photos; the days of the month with a diary are its moments). Until that is read, and when it
 * cannot be, the month shows what it showed without the page.
 */
function RecordsOnly({
  month,
  counts,
  doneStickers,
  quiet,
}: {
  readonly month: YearMonth;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
  readonly quiet: ReactNode;
}) {
  const { insight } = useMonthInsight(month, ["moods", "photos", "moments"]);
  const kept =
    insight !== undefined &&
    (insight.topMood !== undefined ||
      (insight.photos ?? []).length > 0 ||
      (insight.moments ?? []).length > 0);
  if (!kept) return quiet;
  return (
    <div className="flex justify-start px-page">
      <PageEntry month={month} counts={counts} doneStickers={doneStickers} />
    </div>
  );
}

/**
 * The month in one line under the calendar, and for a month that is over the way into its page: always one place, under
 * the line at the left, whatever the length of the line. The slot keeps its
 * place while the numbers are read, and says why when they cannot be (a number made of half the facts is not shown).
 * A month with nothing to count has no line and no sentence: `quiet` is what stands there instead.
 */
export function MonthBanner({
  month,
  quiet,
  holding,
}: {
  readonly month: YearMonth;
  readonly quiet: ReactNode;
  /** What keeps the place of `quiet` while the numbers are read, when the month is empty. */
  readonly holding?: ReactNode;
}) {
  const { numbers, doneStickers, status, refetch } = useMonthNumbers(month);
  if (status === "error")
    return (
      <ErrorState
        title={m.growth_banner_load_title()}
        detail={m.growth_banner_load_detail()}
        onRetry={refetch}
      />
    );
  if (numbers === undefined)
    return (
      <>
        <p aria-hidden className="tabular px-page text-label">
          <span className="text-title">&nbsp;</span>
        </p>
        {holding}
      </>
    );
  const over = month < monthOf(todayOf());
  if (!hasPlanCounts(numbers))
    return over ? (
      <RecordsOnly month={month} counts={numbers} doneStickers={doneStickers} quiet={quiet} />
    ) : (
      quiet
    );
  return (
    <div className="flex flex-col items-start gap-1 px-page">
      <PlanCountLine counts={numbers} />
      {over && <PageEntry month={month} counts={numbers} doneStickers={doneStickers} />}
    </div>
  );
}
