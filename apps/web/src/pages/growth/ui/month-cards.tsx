import { Fade, ImageFade, MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";
import { useNavigate } from "@tanstack/react-router";
import { hasPlanCounts, PlanCountLine, type MomentsResult } from "~/entities/insight/index.ts";
import { EmotionFace } from "~/entities/day-record/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { firstFailure } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { formatShort, monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { EmptyStart, ErrorState, useStaleMark } from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import type { Cards } from "../model/use-growth.ts";
import { Card } from "./card.tsx";
import { RoutineBars, useStepFrom } from "./routine-bars.tsx";

/**
 * The cards of one month: the plans, the routines, the moods and the plans taken up again, all in counts. A card whose
 * reads are going keeps its frame; when a read cannot be made the screen says so once (not in each card). A month with
 * nothing has no card but the empty one (`EmptyStart`, growth-stats F5): the red panda, what gathers here in one line that points at
 * no month, and one way on: this month's is the day's first plan, another month's is this month (J-2 of the design review
 * of 2026.12.02-7). When a read cannot be made but the month's counts were read before (a closed app, no connection),
 * what was read is shown as it was last seen, said in the status slot as the other tabs say it (`useStaleMark`); the
 * error screen is for a month with nothing read at all.
 */
export function MonthCards({
  month,
  cards,
  moments,
}: {
  readonly month: YearMonth;
  readonly cards: Cards;
  readonly moments: MomentsResult;
}) {
  const navigate = useNavigate();
  const openToday = (): void => {
    openDayAnew(todayOf());
    void navigate({ to: "/day" });
  };
  const {
    insight,
    routines,
    emotions,
    recovered,
    status,
    insightStatus,
    moodsNaming,
    stale,
    fetching,
    retry,
  } = cards;
  const online = useOnline();
  const unread = status === "error" && insight === undefined;
  const lastSeen = firstFailure(
    stale,
    moments.stale,
    status === "success" && !online ? "unreachable" : undefined,
  );
  useStaleMark(unread ? undefined : lastSeen);
  const before = useStepFrom(month, insightStatus === "pending" ? undefined : insight?.routines);

  /* a routine whose name could not be read is not drawn: a bar without its name says nothing */
  const routineRows = (insight?.routines ?? []).filter((row) => routines.byId.has(row.routineId));
  /* an emotion whose name is still not known after the list was read again is not drawn: a circle without its name says nothing */
  const moodRows = (insight?.moods ?? [])
    .flatMap((row) => {
      const emotion = emotions.byId.get(row.emotionId);
      return emotion === undefined ? [] : [{ emotion, days: row.days }];
    })
    .sort((a, b) => b.days - a.days);
  const loaded = status !== "pending";
  /* the month says it has routines but none is named yet (the names are read on their own, and a read kept from an earlier visit may not hold them): the card is there, held, while they are read */
  const routinesNaming =
    fetching && (insight?.routines?.length ?? 0) > 0 && routineRows.length === 0;
  const nothing =
    status === "success" &&
    insight !== undefined &&
    !hasPlanCounts(insight) &&
    !routinesNaming &&
    routineRows.length === 0 &&
    moodRows.length === 0 &&
    !moodsNaming &&
    recovered.length === 0;

  const body = () => {
    if (unread)
      return (
        <ErrorState
          title={m.growth_card_load_title()}
          detail={m.growth_card_load_detail()}
          onRetry={retry}
        />
      );

    if (nothing)
      return (
        <EmptyStart
          picture={<ImageFade src={characters.redPanda.sit} alt="" className="h-16 w-auto" />}
          line={m.growth_empty()}
          start={
            month === monthOf(todayOf())
              ? { label: m.calendar_add_today(), onClick: openToday }
              : {
                  label: m.growth_this_month(),
                  /* the button goes with the month it stood in: the focus is put on the name of the month it opened, where a reader goes on from (C-17 of the design review of 2026.12.02-7) */
                  onClick: () =>
                    void navigate({ to: "/growth" }).then(() =>
                      document
                        .querySelector<HTMLElement>("main h1")
                        ?.focus({ preventScroll: true }),
                    ),
                }
          }
          /* it stands where a month's first card does: the cards have no room above them (C-14 of the design review of 2026.12.02-7) */
          className="mt-0"
        />
      );

    return (
      <div className="flex flex-col gap-3 px-margin" aria-busy={!loaded}>
        <Fade
          face={(!loaded || (insight !== undefined && hasPlanCounts(insight))) && "plans"}
          fit
          className="-mb-3 [&>div]:pb-3"
        >
          {(!loaded || (insight !== undefined && hasPlanCounts(insight))) && (
            <Card
              title={m.growth_card_plans()}
              pending={insightStatus === "pending"}
              placeholder="h-7"
            >
              {insight !== undefined && <PlanCountLine counts={insight} />}
            </Card>
          )}
        </Fade>
        <Fade
          face={(!loaded || routineRows.length > 0 || routinesNaming) && "routines"}
          fit
          className="-mb-3 [&>div]:pb-3"
        >
          {(!loaded || routineRows.length > 0 || routinesNaming) && (
            <Card
              title={m.growth_card_routines()}
              pending={
                insightStatus === "pending" || routines.status === "pending" || routinesNaming
              }
              placeholder="h-66"
              onOpen={() => void navigate({ to: "/routines" })}
            >
              <RoutineBars
                month={month}
                rows={routineRows}
                before={before}
                routines={routines.byId}
              />
            </Card>
          )}
        </Fade>
        <Fade
          face={(!loaded || moodsNaming || moodRows.length > 0) && "moods"}
          fit
          className="-mb-3 [&>div]:pb-3"
        >
          {(!loaded || moodsNaming || moodRows.length > 0) && (
            <Card
              title={m.growth_card_moods()}
              pending={insightStatus === "pending" || emotions.status === "pending" || moodsNaming}
              placeholder="h-75"
            >
              <ul className="flex flex-wrap gap-x-3 gap-y-3">
                <MotionRows>
                  {moodRows.map(({ emotion, days }) => (
                    <MotionRow key={emotion.id} className="flex w-16 flex-col items-center gap-1">
                      <EmotionFace emotion={emotion} size={44} />
                      {/* one line cut when long (app.design.15): the word-boundary wrap of EmotionName has no use here */}
                      <span className="w-full truncate text-center text-label">{emotion.name}</span>
                      <span className="tabular text-label text-muted-foreground">
                        {m.growth_mood_days({ days })}
                      </span>
                    </MotionRow>
                  ))}
                </MotionRows>
              </ul>
            </Card>
          )}
        </Fade>
        <Fade face={recovered.length > 0 && "recovered"} fit>
          {recovered.length > 0 && (
            <Card title={m.growth_card_recovered()} pending={false} placeholder="h-12">
              <ul className="flex flex-col">
                <MotionRows>
                  {recovered.map((entry) => (
                    <MotionRow
                      key={entry.key}
                      className="flex min-h-row items-center justify-between gap-3 border-b border-border last:border-b-0"
                    >
                      <span className="line-clamp-2 min-w-0 break-words text-body">
                        {entry.title}
                      </span>
                      <span className="tabular shrink-0 text-label text-muted-foreground">
                        {m.growth_recovered_row({ day: formatShort(entry.doneOn ?? "") })}
                      </span>
                    </MotionRow>
                  ))}
                </MotionRows>
              </ul>
            </Card>
          )}
        </Fade>
      </div>
    );
  };
  return (
    <Fade fit face={unread ? "error" : nothing ? "empty" : "cards"}>
      {body()}
    </Fade>
  );
}
