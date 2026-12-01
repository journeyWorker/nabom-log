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
import { AppBar, MonthSteps } from "~/shared/ui/index.ts";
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
          <div className="flex shrink-0 items-center gap-1">
            <MonthSteps
              away={month !== thisMonth}
              onStep={(by) => goMonth(shiftMonth(month, by))}
              onToday={() => goMonth(thisMonth)}
            />
            <SettingsLink />
          </div>
        }
      />
      <MonthCards month={month} cards={cards} moments={moments} />
    </main>
  );
}
