import { formatMonthTitle, type YearMonth } from "~/shared/lib/dates.ts";
import { AppBar, MonthStepsFrame, MonthTitle, Skeleton } from "~/shared/ui/index.ts";
import { MomentsPending } from "./moments-section.tsx";

/** The album's own paper while the app opens on it: its head and the places of two days. */
export function AlbumPending({ month }: { readonly month: YearMonth }) {
  return (
    <main aria-busy className="flex w-full flex-col gap-4 pb-6">
      <AppBar
        title={<MonthTitle month={month} />}
        titleLabel={formatMonthTitle(month)}
        actions={<MonthStepsFrame />}
      />
      <div aria-hidden className="flex h-target items-center gap-2 px-margin">
        <Skeleton className="h-target w-24 rounded-control" />
        <Skeleton className="h-target w-28 rounded-chip" />
      </div>
      <MomentsPending />
    </main>
  );
}
