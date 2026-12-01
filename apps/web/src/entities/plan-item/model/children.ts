/**
 * The to-dos that hang on a plan or an event (`PlanItem.parent`). A plan is asked for them by its key: the first plan of
 * its chain (`chainRoot ?? id`, so a to-do follows its plan when it is postponed), or `<seriesId>/<day>` for a day of a
 * repeat. The read is tagged with the range the server names such to-dos by, `schedule:children:<key>` (what a write
 * answers in `meta.scopes` when it touches them), so a screen can read again just them.
 */
import { childrenScope, parentKey, parentOfKey } from "@nabom/domain";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  callAll,
  planItemsList,
  type Page,
  queryKeyOf,
  type ListInput,
  type PlanItem,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";
import { applyPending } from "./overlay.ts";
import { ITEMS_PAGE } from "./queries.ts";
import type { Snapshot } from "./snapshot.ts";

/** The key a plan's to-dos hang by: the first plan of its chain, which is the plan itself when it was never postponed. */
export const childKeyOf = (item: Pick<PlanItem, "id" | "chainRoot">): string =>
  item.chainRoot ?? item.id;

/** The key of one day of a repeat. */
export const occurrenceKeyOf = (seriesId: string, date: string): string => `${seriesId}/${date}`;

/** The range the server names the to-dos of one key by. */
export const childrenScopeOf = (key: string): string => childrenScope(parentOfKey(key));

/** What `plan-items.list` is asked for the to-dos of one key (the collection's `parent` condition). */
export const childrenInput = (key: string): ListInput => ({
  where: { parent: key },
  limit: ITEMS_PAGE,
});

/** What `plan-items.list` is asked for the to-dos of several keys at once (`parent` in the keys): one key is asked as `childrenInput`. */
export const childrenBatchInput = (keys: ReadonlyArray<string>): ListInput =>
  keys.length === 1
    ? childrenInput(keys[0] ?? "")
    : { where: { parent: { $in: keys } }, limit: ITEMS_PAGE };

type Waiting = {
  readonly key: string;
  readonly resolve: (items: Page<PlanItem>) => void;
  readonly reject: (error: unknown) => void;
};

let waiting: Array<Waiting> = [];

const readBatch = async (batch: ReadonlyArray<Waiting>): Promise<void> => {
  const keys = [...new Set(batch.map((one) => one.key))];
  try {
    const page = await callAll(planItemsList, childrenBatchInput(keys));
    const byKey = new Map<string, Array<PlanItem>>(keys.map((key) => [key, []]));
    for (const item of page.items)
      if (item.parent !== undefined) byKey.get(parentKey(item.parent))?.push(item);
    for (const one of batch) one.resolve({ items: byKey.get(one.key) ?? [] });
  } catch (error) {
    for (const one of batch) one.reject(error);
  }
};

/**
 * The to-dos of one key, read together with the ones of every key asked for in the same turn (a day of twenty plans asks
 * for twenty keys: that is one read, `parent` in them all, not twenty). Each key keeps its own query (and its range tag),
 * so a write that touches one key's to-dos still reads again just that one.
 */
export const loadChildren = (key: string): Promise<Page<PlanItem>> =>
  new Promise((resolve, reject) => {
    if (waiting.length === 0)
      queueMicrotask(() => {
        const batch = waiting;
        waiting = [];
        void readBatch(batch);
      });
    waiting.push({ key, resolve, reject });
  });

/** The query key of the to-dos of one key: the list's own key, and the range it is tagged with. */
export const childrenQueryKey = (key: string): ReadonlyArray<unknown> => [
  ...queryKeyOf(planItemsList, childrenInput(key)),
  { scope: childrenScopeOf(key) },
];

/** The to-dos that hang on a key as the rows say it now, in the order they were written: a postponed one is counted where it went. */
export const childrenOf = (snapshot: Snapshot, key: string): ReadonlyArray<PlanItem> =>
  snapshot.items.filter(
    (item) =>
      item.parent !== undefined && parentKey(item.parent) === key && item.movedTo === undefined,
  );

/**
 * The to-dos of a plan: the server's answer with the writes still on the device applied on top (a to-do hung, let go, put
 * on a day, checked). `key` is `undefined` while the screen does not know the plan yet.
 */
export const useChildren = (key: string | undefined) => {
  const owner = useViewer().data?.id;
  const queryKey = childrenQueryKey(key ?? "");
  const query = useQuery({
    queryKey,
    queryFn: () => loadChildren(key ?? ""),
    enabled: key !== undefined,
  });
  const pending = useShownWrites(owner, [queryKey]);
  const items = useMemo((): ReadonlyArray<PlanItem> | undefined => {
    if (key === undefined || query.data === undefined) return undefined;
    const today = todayOf();
    const base: Snapshot = { items: query.data.items, occurrences: [], series: [] };
    return childrenOf(applyPending(base, pending, { today, from: today, to: today }), key);
  }, [key, query.data, pending]);
  return { items, isError: query.isError, retry: () => void query.refetch() };
};
