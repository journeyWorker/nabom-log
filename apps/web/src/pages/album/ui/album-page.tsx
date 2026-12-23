import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMoments } from "~/entities/insight/index.ts";
import {
  formatMonthTitle,
  monthOf,
  shiftMonth,
  todayOf,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { useAskedMonth } from "~/shared/lib/history/index.ts";
import { AppBar, MonthSteps, MonthTitle } from "~/shared/ui/index.ts";
import { AlbumPhotoAdd } from "./album-photo-add.tsx";
import { MomentsSection } from "./moments-section.tsx";
import { MonthPageDoor } from "./month-page-door.tsx";

/**
 * 사진첩: the days a person left a photo or a diary on, by month, the latest first. The month is in the address, as on
 * the calendar. Nothing here counts what was done: the numbers are the growth tab's.
 */
export function AlbumPage() {
  const search = useSearch({ from: "/_app/album" });
  const navigate = useNavigate();
  const askedMonth = useAskedMonth();
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  const moments = useMoments(month);
  const goMonth = (target: YearMonth) => void navigate({ to: "/album", search: { m: target } });

  return (
    <main className="flex w-full flex-col gap-4 pb-6">
      <AppBar
        title={<MonthTitle month={month} />}
        titleLabel={formatMonthTitle(month)}
        actions={
          <MonthSteps
            away={month !== thisMonth}
            onStep={(by) => goMonth(shiftMonth(askedMonth(), by))}
            onToday={() => goMonth(thisMonth)}
          />
        }
      />
      <div data-arrive className="flex flex-col gap-4">
        <AlbumPhotoAdd />
        <MonthPageDoor month={month} moments={moments} />
        <MomentsSection key={month} month={month} moments={moments} />
      </div>
    </main>
  );
}
