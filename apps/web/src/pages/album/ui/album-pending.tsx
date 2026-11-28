import {
  formatMonthHead,
  formatMonthTitle,
  isOtherYear,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { AppBar } from "~/shared/ui/index.ts";
import { MomentsPending } from "./moments-section.tsx";

/** The album's own paper while the app opens on it: its head and the places of two days. */
export function AlbumPending({ month }: { readonly month: YearMonth }) {
  return (
    <main aria-busy className="flex w-full flex-col gap-4 pb-6">
      <AppBar
        title={formatMonthHead(month)}
        titleLabel={formatMonthTitle(month)}
        compact={isOtherYear(month)}
        actions={
          <div aria-hidden className="flex shrink-0 items-center">
            <span className="flex size-target items-center justify-center">
              <IconChevronLeft size={24} />
            </span>
            <span className="flex size-target items-center justify-center">
              <IconChevronRight size={24} />
            </span>
          </div>
        }
      />
      <MomentsPending />
    </main>
  );
}
