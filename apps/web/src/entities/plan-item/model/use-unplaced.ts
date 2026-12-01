/**
 * The to-dos not put on a day yet, and the events whose names go before the to-dos put on days: what the column beside the
 * day lists, and what a block of the day names its to-do by (`생일 · 선물 고르기`). Three reads, all the rows of the person's
 * schedule that are asked for by a condition (no stretch of days holds them): to-dos waiting that hang on nothing, to-dos
 * waiting that hang on a plan, and the events. The writes still on the device are applied on top of all three at once, so a
 * to-do that was hung or put just now is where the screen says.
 */
import { parentKey } from "@nabom/domain";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  callAll,
  planItemsList,
  queryKeyOf,
  type ListInput,
  type PlanItem,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";
import { applyPending } from "./overlay.ts";
import { ITEMS_PAGE, WAITING_INPUT } from "./queries.ts";
import type { Snapshot } from "./snapshot.ts";

/** The to-dos waiting that hang on a plan or an event. */
const HANGING_INPUT: ListInput = {
  where: { placement: "someday", moved: false, parent: { $exists: true } },
  limit: ITEMS_PAGE,
};

/** The events that were not moved on. */
const EVENTS_INPUT: ListInput = {
  where: { category: "anniversary", moved: false },
  limit: ITEMS_PAGE,
};

export interface UnplacedGroup {
  /** The key the to-dos hang by: the event's chain. */
  readonly key: string;
  readonly title: string;
  readonly items: ReadonlyArray<PlanItem>;
}

export const useUnplaced = () => {
  const owner = useViewer().data?.id;
  const looseKey = queryKeyOf(planItemsList, WAITING_INPUT);
  const hangingKey = queryKeyOf(planItemsList, HANGING_INPUT);
  const eventsKey = queryKeyOf(planItemsList, EVENTS_INPUT);
  const loose = useQuery({
    queryKey: looseKey,
    queryFn: ({ signal }) => callAll(planItemsList, WAITING_INPUT, signal),
  });
  const hanging = useQuery({
    queryKey: hangingKey,
    queryFn: ({ signal }) => callAll(planItemsList, HANGING_INPUT, signal),
  });
  const events = useQuery({
    queryKey: eventsKey,
    queryFn: ({ signal }) => callAll(planItemsList, EVENTS_INPUT, signal),
  });
  /* a write the server applied after the oldest of the reads was asked is one that read lacks, as in every screen that draws on several reads */
  const pending = useShownWrites(owner, [looseKey, hangingKey, eventsKey]);

  const read = loose.data !== undefined && hanging.data !== undefined && events.data !== undefined;
  const shown = useMemo(() => {
    if (loose.data === undefined || hanging.data === undefined || events.data === undefined)
      return undefined;
    const today = todayOf();
    const base: Snapshot = {
      items: [...loose.data.items, ...hanging.data.items, ...events.data.items],
      occurrences: [],
      series: [],
    };
    const items = applyPending(base, pending, { today, from: today, to: today }).items;
    const titles = new Map<string, string>();
    const eventDays = new Map<string, string>();
    for (const item of items)
      if (item.category === "anniversary" && item.movedTo === undefined) {
        const key = item.chainRoot ?? item.id;
        titles.set(key, item.title);
        if (item.placement.kind === "date") eventDays.set(key, item.placement.on);
      }
    /* the someday list as it is ordered (D100): the to-dos with no day that hang on nothing, done ones too */
    const someday = items.filter(
      (item) =>
        item.placement.kind === "someday" &&
        item.movedTo === undefined &&
        item.parent === undefined,
    );
    const waiting = items.filter(
      (item) =>
        item.placement.kind === "someday" && item.outcome === "open" && item.movedTo === undefined,
    );
    const groups = new Map<string, PlanItem[]>();
    const unparented: PlanItem[] = [];
    for (const item of waiting) {
      const key = item.parent === undefined ? undefined : parentKey(item.parent);
      if (key === undefined || !titles.has(key)) unparented.push(item);
      else groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return {
      titles,
      eventDays,
      waiting,
      someday,
      loose: unparented,
      groups: [...groups].map(([key, rows]): UnplacedGroup => ({
        key,
        title: titles.get(key) ?? "",
        items: rows,
      })),
    };
  }, [loose.data, hanging.data, events.data, pending]);

  return {
    read,
    /** The names of the events by the key their to-dos hang by. */
    titles: shown?.titles,
    /** The day of each event by the same key. */
    eventDays: shown?.eventDays,
    /** Every to-do waiting with no day, the ones of an event too. */
    waiting: shown?.waiting,
    /** The whole someday list (done ones too): what a part of it shown beside the day is ordered within. */
    someday: shown?.someday,
    loose: shown?.loose,
    groups: shown?.groups,
    isError: loose.isError || hanging.isError || events.isError,
    retry: () => {
      void loose.refetch();
      void hanging.refetch();
      void events.refetch();
    },
  };
};
