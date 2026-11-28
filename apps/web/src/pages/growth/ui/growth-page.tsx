import { useElementScrollRestoration, useNavigate, useSearch } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
import {
  formatMonthHead,
  isOtherYear,
  formatMonthTitle,
  monthOf,
  shiftMonth,
  todayOf,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import { Button, IconButton, AppBar } from "~/shared/ui/index.ts";
import { SettingsLink } from "~/widgets/app-shell/index.ts";
import { useGrowth } from "../model/use-growth.ts";
import { MonthCards } from "./month-cards.tsx";

/** 성장: the month's cards (the month is in the address, as on the calendar), and the gear that opens the menu. */
export function GrowthPage() {
  const search = useSearch({ from: "/_app/growth" });
  const navigate = useNavigate();
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  const { cards, moments } = useGrowth(month);
  /* closing a day opened from a card comes back to the card's place: the router remembers where the page was left, but it
     puts it back before the cards are drawn, when the page is still short, so it is put back again once they are */
  const left = useElementScrollRestoration({ getElement: () => window });
  const ready = cards.status !== "pending" && moments.status !== "pending";
  const putBack = useRef(false);
  useLayoutEffect(() => {
    if (!ready || putBack.current || left === undefined) return;
    putBack.current = true;
    window.scrollTo({ top: left.scrollY, left: left.scrollX });
  }, [ready, left]);
  const goMonth = (target: YearMonth) => void navigate({ to: "/growth", search: { m: target } });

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
            <SettingsLink />
          </div>
        }
      />
      <MonthCards month={month} cards={cards} moments={moments} />
    </main>
  );
}
