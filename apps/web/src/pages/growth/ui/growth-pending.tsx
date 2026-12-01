import {
  formatMonthHead,
  isOtherYear,
  formatMonthTitle,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconSettings } from "~/shared/ui/art/index.ts";
import { AppBar, MonthStepsFrame } from "~/shared/ui/index.ts";
import { Card } from "./card.tsx";

/**
 * The growth tab's own paper while the app opens on it: its head and the frames of its cards, in the
 * places the tab will put them, so the calendar's grid is not drawn for a moment first.
 */
export function GrowthPending({ month }: { readonly month: YearMonth }) {
  return (
    <main aria-busy className="flex w-full flex-col gap-4 pb-6">
      <AppBar
        title={formatMonthHead(month)}
        titleLabel={formatMonthTitle(month)}
        compact={isOtherYear(month)}
        actions={
          <div aria-hidden className="flex shrink-0 items-center gap-1">
            <MonthStepsFrame />
            <span className="flex size-target items-center justify-center">
              <IconSettings size={24} />
            </span>
          </div>
        }
      />
      <div aria-label={m.common_loading()} className="flex flex-col gap-3 px-page">
        <Card title={m.growth_card_plans()} pending placeholder="h-7" />
        <Card title={m.growth_card_routines()} pending placeholder="h-66" />
        <Card title={m.growth_card_moods()} pending placeholder="h-75" />
      </div>
    </main>
  );
}
