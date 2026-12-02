import { formatMonthTitle, type YearMonth } from "~/shared/lib/dates.ts";
import { AppBar, MonthStepsFrame, MonthTitle } from "~/shared/ui/index.ts";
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
      <MomentsPending />
    </main>
  );
}
