import { useNavigate } from "@tanstack/react-router";
import type { MomentCard as Moment } from "@nabom/domain";
import { useState } from "react";
import type { MomentMonth, MomentsResult } from "~/entities/insight/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, partsOf, todayOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import {
  Button,
  EmptyStart,
  ErrorState,
  MasonryGrid,
  ReadError,
  Skeleton,
} from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { DayViewer } from "./day-viewer.tsx";
import { MomentCard } from "./moment-card.tsx";

/** The frames of the cards while they are read: two bricks of a card's height, side by side as the wall stands. */
export function MomentsPending() {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-3 px-margin sm:grid-cols-3">
      <Skeleton className="h-64 w-full rounded-group" />
      <Skeleton className="h-64 w-full rounded-group" />
    </div>
  );
}

/**
 * The months drawn when `before` earlier ones were asked for: they start at the head's month when it has days, and at
 * the latest month before it when it has none.
 */
export const shownMonths = (
  months: ReadonlyArray<MomentMonth>,
  month: YearMonth,
  before: number,
): ReadonlyArray<MomentMonth> => months.slice(0, (months[0]?.month === month ? 1 : 0) + before);

interface SectionProps {
  readonly month: YearMonth;
  readonly moments: MomentsResult;
  /** The photos drawn from the device's files (`useDeviceCards`). */
  readonly ofDevice: ReadonlySet<string>;
  /** The days whose pile has no photo left. */
  readonly emptied: ReadonlySet<LocalDate>;
  /** How many months before the head's the person has asked for. */
  readonly before: number;
  readonly onMore: () => void;
  /** The day the head line speaks of: its card says nothing. */
  readonly claimed: LocalDate | undefined;
  readonly onOpenSheet: Parameters<typeof MomentCard>[0]["onOpenSheet"];
  readonly onPick: Parameters<typeof MomentCard>[0]["onPick"];
}

/**
 * The days of the album with a photo or a diary, the latest first. A month without any says so under the head, and
 * 지난 달 보기 (only when an earlier month has some) goes to the latest month that has; 더 보기 then goes on, one
 * month a press.
 */
export function MomentsSection(props: SectionProps) {
  const { month, moments } = props;
  const empty =
    moments.status === "success" &&
    month === monthOf(todayOf()) &&
    moments.months.length === 0 &&
    !moments.hasMore;
  return (
    /* not `fit`: nothing stands under it, and a height that follows the wall's would cut its foot while a card grows */
    <Fade face={empty ? "empty" : moments.status}>
      <MomentsContent {...props} empty={empty} />
    </Fade>
  );
}

function MomentsContent({
  month,
  moments,
  ofDevice,
  emptied,
  before,
  onMore,
  claimed,
  onOpenSheet,
  onPick,
  empty,
}: SectionProps & { readonly empty: boolean }) {
  /* the day whose photos are open large; it stays after they close, so the layer leaves with its photo drawn */
  const [viewing, setViewing] = useState<{ card: Moment; openId: string | undefined }>();
  const navigate = useNavigate();
  if (moments.status === "error")
    return (
      <div className="px-margin">
        <ReadError title={m.growth_moments_load_title()} onRetry={moments.refetch} />
      </div>
    );
  if (moments.status === "pending") return <MomentsPending />;
  // an account with no photo and no diary in any month: what gathers here, and the first thing to do (not a sentence about this month)
  if (empty)
    return (
      <EmptyStart
        line={m.growth_album_empty()}
        start={{
          label: m.growth_album_start(),
          onClick: () => void navigate({ to: "/day/$date/review", params: { date: todayOf() } }),
        }}
      />
    );
  const own = moments.months[0]?.month === month;
  const shown = shownMonths(moments.months, month, before);
  const hidden = moments.months.length > shown.length || moments.hasMore;
  const more = () => {
    if (moments.months.length <= shown.length) moments.loadMore();
    onMore();
  };
  return (
    <section className="flex flex-col gap-3 px-margin">
      <h2 className="sr-only">{m.growth_moments_title()}</h2>
      <Fade fit face={!own && "no-month"} className="-mb-3">
        <p className="pb-3 text-label text-muted-foreground">{m.growth_moments_none()}</p>
      </Fade>
      {shown.map(({ month: each, cards }) => {
        const { year, month: number } = partsOf(`${each}-01`);
        return (
          <Fade
            key={each}
            face={each}
            appear
            className="[&>div]:flex [&>div]:flex-col [&>div]:gap-2"
          >
            {/* the head already says the month that is looked at: a month is named here only when it is another one, or when several follow one another */}
            {(shown.length > 1 || each !== month) && (
              <h3 className="tabular text-label font-medium text-muted-foreground">
                {m.growth_moments_month_heading({ year, month: number })}
              </h3>
            )}
            <MasonryGrid items={cards} keyOf={(card) => card.day}>
              {(card) => (
                <MomentCard
                  card={card}
                  quiet={card.day === claimed}
                  ofDevice={ofDevice}
                  emptied={emptied.has(card.day)}
                  onView={(photos) => setViewing({ card: { ...card, photos }, openId: photos[0] })}
                  onOpenSheet={onOpenSheet}
                  onPick={onPick}
                />
              )}
            </MasonryGrid>
          </Fade>
        );
      })}
      <Fade
        fit
        face={moments.moreFailed ? "error" : hidden && (shown.length === 0 ? "earlier" : "more")}
        className="[&>div]:flex [&>div]:flex-col"
      >
        {/* the months read stay, and it is they that are read again by themselves, not the one before them: nothing is promised of it */}
        {moments.moreFailed && (
          <ErrorState
            title={m.growth_moments_more_failed_title()}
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
      </Fade>
      {viewing !== undefined && (
        <DayViewer
          key={viewing.card.day}
          card={viewing.card}
          openId={viewing.openId}
          onOpenId={(openId) => setViewing({ card: viewing.card, openId })}
        />
      )}
    </section>
  );
}
