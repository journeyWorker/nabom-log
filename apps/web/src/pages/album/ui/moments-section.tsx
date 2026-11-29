import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { MomentsResult } from "~/entities/insight/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, partsOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { Button, EmptyStart, ErrorState, Skeleton } from "~/shared/ui/index.ts";
import { MomentCard } from "./moment-card.tsx";

/** The frames of the cards while they are read: two days of a card's height. */
export function MomentsPending() {
  return (
    <div aria-hidden className="flex flex-col gap-3 px-page">
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

/**
 * The days of the album with a photo or a diary, the latest first. A month without any says so under the head, and
 * 지난 달 보기 (only when an earlier month has some) goes to the latest month that has; 더 보기 then goes on, one
 * month a press.
 */
export function MomentsSection({
  month,
  moments,
}: {
  readonly month: YearMonth;
  readonly moments: MomentsResult;
}) {
  /* how many months before the head's the person has asked for */
  const [before, setBefore] = useState(0);
  const navigate = useNavigate();
  if (moments.status === "error")
    return (
      <ErrorState
        title={m.growth_moments_load_title()}
        detail={m.growth_moments_load_detail()}
        onRetry={moments.refetch}
      />
    );
  if (moments.status === "pending") return <MomentsPending />;
  // an account with no photo and no diary in any month: what gathers here, and the first thing to do (not a sentence about this month)
  if (month === monthOf(todayOf()) && moments.months.length === 0 && !moments.hasMore)
    return (
      <EmptyStart
        line={m.growth_album_empty()}
        start={{
          label: m.growth_album_start(),
          onClick: () => void navigate({ to: "/day/$date/review", params: { date: todayOf() } }),
        }}
      />
    );
  /* the months read start at the head's month when it has days, and at the latest month before it when it has none */
  const own = moments.months[0]?.month === month ? 1 : 0;
  const shown = moments.months.slice(0, own + before);
  const hidden = moments.months.length > shown.length || moments.hasMore;
  const more = () => {
    if (moments.months.length <= shown.length) moments.loadMore();
    setBefore(before + 1);
  };
  return (
    <section className="flex flex-col gap-3 px-page">
      <h2 className="sr-only">{m.growth_moments_title()}</h2>
      {own === 0 && <p className="text-label text-muted-foreground">{m.growth_moments_none()}</p>}
      {shown.map(({ month: each, cards }) => {
        const { year, month: number } = partsOf(`${each}-01`);
        return (
          <div key={each} className="flex flex-col gap-2">
            {/* the head already says the month that is looked at: a month is named here only when it is another one, or when several follow one another */}
            {(shown.length > 1 || each !== month) && (
              <h3 className="tabular text-label font-medium text-muted-foreground">
                {m.growth_moments_month_heading({ year, month: number })}
              </h3>
            )}
            <ul className="flex flex-col gap-2">
              {cards.map((card) => (
                <MomentCard key={card.day} card={card} />
              ))}
            </ul>
          </div>
        );
      })}
      {moments.moreFailed && (
        <ErrorState
          title={m.growth_moments_more_failed_title()}
          detail={m.growth_moments_load_detail()}
          onRetry={moments.loadMore}
          className="px-0 py-2"
        />
      )}
      {hidden && !moments.moreFailed && (
        <Button
          variant={shown.length === 0 ? "ghost" : "outline"}
          size="touch"
          pending={moments.loadingMore}
          onClick={more}
          className={
            shown.length === 0 ? "-ml-3 self-start px-3 text-muted-foreground" : "self-center"
          }
        >
          {(shown.length === 0 ? m.growth_moments_previous : m.growth_moments_more)()}
        </Button>
      )}
    </section>
  );
}
