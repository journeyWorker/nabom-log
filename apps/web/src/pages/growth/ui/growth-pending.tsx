import { formatMonthTitle, type YearMonth } from "~/shared/lib/dates.ts";
import { IconSettings } from "~/shared/ui/art/index.ts";
import { AppBar, MonthStepsFrame, MonthTitle } from "~/shared/ui/index.ts";
import { PendingBody } from "~/widgets/app-shell/index.ts";

/**
 * The growth tab's own paper while the app opens on it: its head with the places of its steps and its gear, where the
 * tab will put them, so the calendar's grid is not drawn for a moment first. Its cards come into the body under it.
 */
export function GrowthPending({ month }: { readonly month: YearMonth }) {
  return (
    <main aria-busy className="flex w-full flex-1 flex-col">
      <AppBar
        title={<MonthTitle month={month} />}
        titleLabel={formatMonthTitle(month)}
        actions={
          <div aria-hidden className="flex shrink-0 items-center gap-1">
            <MonthStepsFrame />
            <span className="flex size-target items-center justify-center">
              <IconSettings size={24} />
            </span>
          </div>
        }
      />
      <PendingBody />
    </main>
  );
}
