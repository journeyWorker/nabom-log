import { lastDayOf, parentKey } from "@nabom/domain";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { applyPending, childKeyOf, type Snapshot } from "~/entities/plan-item/index.ts";
import {
  callAll,
  planItemsList,
  queryKeyOf,
  type ListInput,
  type PlanItem,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { addDays, partsOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";

/** Events that are not waited on for their to-dos show for this many days before the day. */
export const EVENT_DAYS = 30;

/** One page of plan items is the most the collection gives; a longer answer is read page by page (`callAll`). */
const PAGE = 200;

/** The plans on a day that has not passed: an event and the plans that may have to-dos still hanging on them. */
export const upcomingInput = (today: LocalDate): ListInput => ({
  where: { placement: "date", moved: false, endOn: { $gte: today } },
  sort: [{ field: "on", dir: "asc" }],
  limit: PAGE,
});

/** The to-dos that hang on a plan or an event, done or not: the preparing of each, counted. */
export const PREPARING_INPUT: ListInput = { where: { parent: { $exists: true } }, limit: PAGE };

/** An event, or a plan that still has to-dos to do, as the 할 일 tab's card draws it. */
export interface EventCard {
  readonly item: PlanItem;
  readonly day: LocalDate;
  readonly lastDay: LocalDate;
  /** The to-dos hanging on it, and how many are done. */
  readonly total: number;
  readonly done: number;
  /** Not done and on no day yet: the ones that wait to be put on a day. */
  readonly unplaced: number;
}

const daysBetween = (from: LocalDate, to: LocalDate): number => {
  const a = partsOf(from);
  const b = partsOf(to);
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000,
  );
};

/** How many days from `today` the card's day is: negative once it has begun. */
export const daysUntil = (card: EventCard, today: LocalDate): number =>
  daysBetween(today, card.day);

/**
 * The cards of the 이벤트 group, the nearest day first: the events that still have a to-do to do (until their day has
 * passed), the events in the next {@link EVENT_DAYS} days, and the plans that are not events but have a to-do left.
 * A card is as the rows say now: the writes waiting on the device are applied on top.
 */
export const useEvents = () => {
  const owner = useViewer().data?.id;
  const today = todayOf();
  const upcoming = useQuery({
    queryKey: queryKeyOf(planItemsList, upcomingInput(today)),
    queryFn: ({ signal }) => callAll(planItemsList, upcomingInput(today), signal),
  });
  const preparing = useQuery({
    queryKey: queryKeyOf(planItemsList, PREPARING_INPUT),
    queryFn: ({ signal }) => callAll(planItemsList, PREPARING_INPUT, signal),
  });
  const pending = useShownWrites(owner, Math.min(upcoming.dataUpdatedAt, preparing.dataUpdatedAt));

  const cards = useMemo((): ReadonlyArray<EventCard> | undefined => {
    if (upcoming.data === undefined || preparing.data === undefined) return undefined;
    const rows = new Map<string, PlanItem>();
    for (const item of [...upcoming.data.items, ...preparing.data.items]) rows.set(item.id, item);
    const base: Snapshot = { items: [...rows.values()], occurrences: [], series: [] };
    const { items } = applyPending(base, pending, { today, from: today, to: today });

    const hanging = new Map<string, PlanItem[]>();
    for (const item of items) {
      if (item.parent === undefined || item.movedTo !== undefined) continue;
      const key = parentKey(item.parent);
      hanging.set(key, [...(hanging.get(key) ?? []), item]);
    }
    const near = addDays(today, EVENT_DAYS);
    return items
      .flatMap((item): ReadonlyArray<EventCard> => {
        if (
          item.parent !== undefined ||
          item.placement.kind !== "date" ||
          item.movedTo !== undefined ||
          item.outcome === "done"
        )
          return [];
        const day = item.placement.on;
        const lastDay = lastDayOf(item) ?? day;
        if (lastDay < today) return [];
        const children = hanging.get(childKeyOf(item)) ?? [];
        const left = children.filter((child) => child.outcome === "open");
        const isEvent = item.category === "anniversary";
        if (!(left.length > 0 || (isEvent && day <= near))) return [];
        return [
          {
            item,
            day,
            lastDay,
            total: children.length,
            done: children.length - left.length,
            unplaced: left.filter((child) => child.placement.kind === "someday").length,
          },
        ];
      })
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.item.id < b.item.id ? -1 : 1));
  }, [upcoming.data, preparing.data, pending, today]);

  const failed = upcoming.isError || preparing.isError;
  return {
    cards,
    isError: cards === undefined && failed,
    retry: () => {
      void upcoming.refetch();
      void preparing.refetch();
    },
  };
};
