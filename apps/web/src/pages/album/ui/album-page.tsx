import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMoments } from "~/entities/insight/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  formatMonthHead,
  formatMonthTitle,
  isOtherYear,
  monthOf,
  shiftMonth,
  todayOf,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { AppBar, Button, IconButton } from "~/shared/ui/index.ts";
import { MomentsSection } from "./moments-section.tsx";
import { MonthPageDoor } from "./month-page-door.tsx";

/**
 * 사진첩: the days a person left a photo or a diary on, by month, the latest first. The month is in the address, as on
 * the calendar. Nothing here counts what was done: the numbers are the growth tab's.
 */
export function AlbumPage() {
  const search = useSearch({ from: "/_app/album" });
  const navigate = useNavigate();
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  const moments = useMoments(month);
  const goMonth = (target: YearMonth) => void navigate({ to: "/album", search: { m: target } });

  return (
    <main className="flex w-full flex-col gap-4 pb-6">
      <AppBar
        title={formatMonthHead(month)}
        titleLabel={formatMonthTitle(month)}
        compact={isOtherYear(month)}
        actions={
          <div className="flex shrink-0 items-center">
            {month !== thisMonth && (
              <Button
                variant="ghost"
                size="touch"
                className="min-w-target px-2"
                onClick={() => goMonth(thisMonth)}
              >
                {m.common_today()}
              </Button>
            )}
            <IconButton
              variant="ghost"
              label={m.common_prev_month()}
              onClick={() => goMonth(shiftMonth(month, -1))}
            >
              <IconChevronLeft size={24} />
            </IconButton>
            <IconButton
              variant="ghost"
              label={m.common_next_month()}
              onClick={() => goMonth(shiftMonth(month, 1))}
            >
              <IconChevronRight size={24} />
            </IconButton>
          </div>
        }
      />
      <MonthPageDoor month={month} moments={moments} />
      <MomentsSection key={month} month={month} moments={moments} />
    </main>
  );
}
