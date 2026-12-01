import { parentKey } from "@nabom/domain";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { applyPending, childKeyOf, type Entry, type Snapshot } from "~/entities/plan-item/index.ts";
import {
  callAll,
  planItemsList,
  queryKeyOf,
  type Category,
  type ListInput,
  type PlanItem,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { addDays, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";
import {
  UPCOMING_DAYS,
  useUpcomingDays,
  type UpcomingDay,
} from "~/features/upcoming-days/index.ts";

/** One page of plan items is the most the collection gives; a longer answer is read page by page (`callAll`). */
const PAGE = 200;

/** The events from today on: the ones past the next {@link UPCOMING_DAYS} days are cards too while a to-do is left to do for them. */
export const upcomingInput = (today: LocalDate): ListInput => ({
  where: { category: "anniversary", placement: "date", moved: false, endOn: { $gte: today } },
  sort: [{ field: "on", dir: "asc" }],
  limit: PAGE,
});

/** The to-dos that hang on a plan or an event, done or not: the preparing of each, counted. */
export const PREPARING_INPUT: ListInput = { where: { parent: { $exists: true } }, limit: PAGE };

/** A card of the 이벤트 group: an event or an important plan, or a red day (which has no plan to open). */
export interface EventCard {
  readonly key: string;
  readonly title: string;
  /** The kind that gives the card its face; none for a red day. */
  readonly category: Category | undefined;
  readonly day: LocalDate;
  readonly lastDay: LocalDate;
  /** The address of the plan's page (the id of its row and the day of it), or none for a red day: that opens the day. */
  readonly page: { readonly id: string; readonly on: LocalDate } | undefined;
  /** The to-dos hanging on it, and how many are done. */
  readonly total: number;
  readonly done: number;
  /** Not done and on no day yet: the ones that wait to be put on a day. */
  readonly unplaced: number;
}

const daysBetween = (from: LocalDate, to: LocalDate): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** How many days from `today` the card's day is: negative once a stretch of days has begun. */
export const daysUntil = (card: EventCard, today: LocalDate): number =>
  daysBetween(today, card.day);

/** What names a row in the address `/day/$date/items/$id`: an item's own id, or the series of an occurrence. */
const pageOf = (entry: Entry): NonNullable<EventCard["page"]> => ({
  id: entry.ref.kind === "item" ? entry.ref.id : entry.ref.seriesId,
  on: entry.on,
});

/**
 * The cards of the 이벤트 group, in the person's order (D100; the ones it does not name after them, the nearest first): the days that are coming (`useUpcomingDays`, the list the calendar
 * shows the first three of: events, important plans and red days of the next 30 days), and the events past them that
 * still have a to-do to do until their day has passed. A card is as the rows say now: the writes waiting on the device are
 * applied on top.
 */
export const useEvents = () => {
  const owner = useViewer().data?.id;
  const today = todayOf();
  const coming = useUpcomingDays();
  const beyond = useQuery({
    queryKey: queryKeyOf(planItemsList, upcomingInput(today)),
    queryFn: ({ signal }) => callAll(planItemsList, upcomingInput(today), signal),
  });
  const preparing = useQuery({
    queryKey: queryKeyOf(planItemsList, PREPARING_INPUT),
    queryFn: ({ signal }) => callAll(planItemsList, PREPARING_INPUT, signal),
  });
  const pending = useShownWrites(owner, Math.min(beyond.dataUpdatedAt, preparing.dataUpdatedAt));

  const cards = useMemo((): ReadonlyArray<EventCard> | undefined => {
    if (coming.status !== "success" || beyond.data === undefined || preparing.data === undefined)
      return undefined;
    const rows = new Map<string, PlanItem>();
    for (const item of [...beyond.data.items, ...preparing.data.items]) rows.set(item.id, item);
    const base: Snapshot = { items: [...rows.values()], occurrences: [], series: [] };
    const { items } = applyPending(base, pending, { today, from: today, to: today });

    const hanging = new Map<string, PlanItem[]>();
    for (const item of items) {
      if (item.parent === undefined || item.movedTo !== undefined) continue;
      const key = parentKey(item.parent);
      hanging.set(key, [...(hanging.get(key) ?? []), item]);
    }
    const counted = (key: string | undefined) => {
      const children = key === undefined ? [] : (hanging.get(key) ?? []);
      const left = children.filter((child) => child.outcome === "open");
      return {
        total: children.length,
        done: children.length - left.length,
        unplaced: left.filter((child) => child.placement.kind === "someday").length,
        left: left.length,
      };
    };

    const near = addDays(today, UPCOMING_DAYS);
    const shown = new Set(coming.days.flatMap((day) => (day.entry === undefined ? [] : [day.key])));
    const ofDay = (day: UpcomingDay): EventCard => {
      const { left: _left, ...count } = counted(day.entry?.childKey);
      return {
        key: day.key,
        title: day.title,
        category: day.entry?.category,
        day: day.date,
        lastDay: day.lastDate,
        page: day.entry === undefined ? undefined : pageOf(day.entry),
        ...count,
      };
    };
    const later = items.flatMap((item): ReadonlyArray<EventCard> => {
      if (
        item.parent !== undefined ||
        item.category !== "anniversary" ||
        item.placement.kind !== "date" ||
        item.movedTo !== undefined ||
        item.outcome === "done" ||
        shown.has(item.id) ||
        item.placement.on <= near
      )
        return [];
      const { left, ...count } = counted(childKeyOf(item));
      if (left === 0) return [];
      return [
        {
          key: item.id,
          title: item.title,
          category: item.category,
          day: item.placement.on,
          lastDay: item.placement.on,
          page: { id: item.id, on: item.placement.on },
          ...count,
        },
      ];
    });
    /* one order for the days that are coming (D100): the group, its sheet and the calendar's sheet */
    return coming.order.arrange(
      [...coming.days.map(ofDay), ...later.toSorted((a, b) => a.day.localeCompare(b.day))],
      (card) => card.key,
    );
  }, [coming.status, coming.days, coming.order, beyond.data, preparing.data, pending, today]);

  const failed = coming.status === "error" || beyond.isError || preparing.isError;
  return {
    cards,
    /** The nearest card by date, wherever it stands. */
    nearestKey: coming.days[0]?.key,
    order: coming.order,
    isError: cards === undefined && failed,
    retry: () => {
      coming.refetch();
      void beyond.refetch();
      void preparing.refetch();
    },
  };
};
