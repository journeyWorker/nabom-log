import { useNavigate } from "@tanstack/react-router";
import { hasPlanCounts, PlanCountLine, type MomentsResult } from "~/entities/insight/index.ts";
import { EmotionFaceById } from "~/entities/day-record/index.ts";
import { RoutineDot } from "~/entities/routine/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort, monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { EmptyStart, ErrorState, useStaleMark } from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import type { Cards } from "../model/use-growth.ts";
import { Card } from "./card.tsx";

/** The share of a routine's occurrences that have a sticker, as the length of its bar: no minimum, nothing added. A routine with no weekday has none. */
const barWidth = (stuck: number, occurrences: number): string =>
  `${occurrences === 0 ? 0 : (stuck / occurrences) * 100}%`;

/**
 * The cards of one month: the plans, the routines, the moods and the plans taken up again, all in counts. A card whose
 * reads are going keeps its frame; when a read cannot be made the screen says so once (not in each card). A month with
 * nothing has no card: the first month of a person, with no record anywhere, has one line and one way to begin. When a
 * read cannot be made but the month's counts were read before (a closed app, no connection), what was read is shown
 * as it was last seen, said in the status slot as the other tabs say it (`useStaleMark`); the error screen is for a month with
 * nothing read at all.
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
  const lastSeen = stale || moments.stale || (status === "success" && !online);
  useStaleMark(lastSeen && !unread);

  if (unread)
    return (
      <ErrorState
        title={m.growth_card_load_title()}
        detail={m.growth_card_load_detail()}
        onRetry={retry}
      />
    );

  /* a routine whose name could not be read is not drawn: a bar without its name says nothing */
  const routineRows = (insight?.routines ?? []).filter((row) => routines.byId.has(row.routineId));
  /* an emotion whose name is still not known after the list was read again is not drawn: a circle without its name says nothing */
  const moodRows = (insight?.moods ?? [])
    .filter((row) => emotions.byId.has(row.emotionId))
    .toSorted((a, b) => b.days - a.days);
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

  if (nothing) {
    const first =
      month === monthOf(todayOf()) && moments.status === "success" && moments.months.length === 0;
    // the first month of a person says what gathers here and gives the first thing to do; any other month with nothing has no card and no sentence
    if (!first) return null;
    return (
      <EmptyStart
        picture={<img src={characters.ttongguri.sit} alt="" className="h-16 w-auto" />}
        line={m.growth_empty()}
        start={{ label: m.calendar_add_today(), onClick: () => void navigate({ to: "/day" }) }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3 px-page" aria-busy={!loaded}>
      {(!loaded || (insight !== undefined && hasPlanCounts(insight))) && (
        <Card title={m.growth_card_plans()} pending={insightStatus === "pending"} placeholder="h-7">
          {insight !== undefined && <PlanCountLine counts={insight} />}
        </Card>
      )}
      {(!loaded || routineRows.length > 0 || routinesNaming) && (
        <Card
          title={m.growth_card_routines()}
          pending={insightStatus === "pending" || routines.status === "pending" || routinesNaming}
          placeholder="h-66"
          onOpen={() => void navigate({ to: "/routines" })}
        >
          <ul className="flex flex-col gap-3">
            {routineRows.map((row) => {
              const routine = routines.byId.get(row.routineId);
              if (routine === undefined) return null;
              return (
                <li key={row.routineId} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <RoutineDot color={routine.color} />
                    <span className="tabular text-body">
                      {row.occurrences === 0
                        ? m.growth_routine_done({ name: routine.name, days: row.done })
                        : m.growth_routine_row({
                            name: routine.name,
                            stuck: row.stuck,
                            occurrences: row.occurrences,
                          })}
                    </span>
                  </div>
                  {/* a routine with no weekday has no days to fill: only the number of days it was done */}
                  {row.occurrences > 0 && (
                    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-card">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: barWidth(row.stuck, row.occurrences) }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {(!loaded || moodsNaming || moodRows.length > 0) && (
        <Card
          title={m.growth_card_moods()}
          pending={insightStatus === "pending" || emotions.status === "pending" || moodsNaming}
          placeholder="h-75"
        >
          <ul className="flex flex-wrap gap-x-3 gap-y-3">
            {moodRows.map((row) => (
              <li key={row.emotionId} className="flex w-16 flex-col items-center gap-1">
                <EmotionFaceById emotionId={row.emotionId} size={44} />
                <span className="w-full truncate text-center text-label">
                  {emotions.byId.get(row.emotionId)?.name}
                </span>
                <span className="tabular text-label text-muted-foreground">
                  {m.growth_mood_days({ days: row.days })}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {recovered.length > 0 && (
        <Card title={m.growth_card_recovered()} pending={false} placeholder="h-12">
          <ul className="flex flex-col">
            {recovered.map((entry) => (
              <li
                key={entry.key}
                className="flex min-h-row items-center justify-between gap-3 border-b border-border last:border-b-0"
              >
                <span className="line-clamp-2 min-w-0 break-words text-body">{entry.title}</span>
                <span className="tabular shrink-0 text-label text-muted-foreground">
                  {m.growth_recovered_row({ day: formatShort(entry.doneOn ?? "") })}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
