import { formatMonthTitle, type YearMonth } from "~/shared/lib/dates.ts";
import { AppBar, MonthStepsFrame, MonthTitle } from "~/shared/ui/index.ts";
import { PendingBody } from "~/widgets/app-shell/index.ts";

/** The album's own paper while the app opens on it: its head with the place of its steps. Its days come into the body under it. */
export function AlbumPending({ month }: { readonly month: YearMonth }) {
  return (
    <main aria-busy className="flex w-full flex-1 flex-col">
      <AppBar
        title={<MonthTitle month={month} />}
        titleLabel={formatMonthTitle(month)}
        actions={<MonthStepsFrame />}
      />
      <PendingBody />
    </main>
  );
}
