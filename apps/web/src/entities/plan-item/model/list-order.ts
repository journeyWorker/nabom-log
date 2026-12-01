/**
 * The order a person gave a list of the schedule (D100): a day's rows (`day:<date>`, the list and the band of the timetable
 * alike), the someday list, the to-dos of one plan (`children:<key>`) and the days that are coming (`upcoming`). The server's
 * answer with the orders still on the device drawn on top: an order is one write of the whole list, so the last one waiting
 * is the list's order; one the rule refuses (a name twice) changes nothing here, as the server refuses it too. The rows are
 * put in it by `arrange` (`@nabom/domain`), the server's and the CLI's own rule.
 */
import { arrange, orderRefusal } from "@nabom/domain";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";
import {
  callAll,
  listOrdersList,
  queryKeyOf,
  type ListInput,
  type Page,
} from "~/shared/api/index.ts";
import type { ListOrder } from "@nabom/contract";
import { useViewer } from "~/shared/auth/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { useShownWrites, type OutboxRow } from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";

/** What `list-orders.list` is asked for the orders of some lists. */
export const ordersInput = (lists: ReadonlyArray<string>): ListInput => ({
  where: { list: { $in: [...lists] } },
  limit: 200,
});

type Waiting = {
  readonly list: string;
  /** The read's own: a screen that went (a sign-out, another page) takes its read back. */
  readonly signal: AbortSignal;
  readonly resolve: (order: ReadonlyArray<string> | null) => void;
  readonly reject: (error: unknown) => void;
};

let waiting: Array<Waiting> = [];

/**
 * One read for the lists of a batch. It is taken back once every read that asked for it is (`signal`): a batch whose reads
 * all went before it left does not leave, as no read of the app leaves for a screen that is gone.
 */
const readBatch = async (batch: ReadonlyArray<Waiting>): Promise<void> => {
  const lists = [...new Set(batch.map((one) => one.list))];
  const together = new AbortController();
  const takeBack = (): void => {
    if (batch.every((one) => one.signal.aborted)) together.abort();
  };
  for (const one of batch) one.signal.addEventListener("abort", takeBack, { once: true });
  takeBack();
  try {
    const page: Page<ListOrder> = await callAll(
      listOrdersList,
      ordersInput(lists),
      together.signal,
    );
    const byList = new Map(page.items.map((each) => [each.list, each.order] as const));
    for (const one of batch) one.resolve(byList.get(one.list) ?? null);
  } catch (error) {
    for (const one of batch) one.reject(error);
  }
};

/**
 * The order of one list, read with the ones of every list asked for in the same turn (a screen of a day, its someday list
 * and its plans' to-dos is one read). `null` is a list no order was given.
 */
const loadOrder = (list: string, signal: AbortSignal): Promise<ReadonlyArray<string> | null> => {
  const { promise, resolve, reject } = Promise.withResolvers<ReadonlyArray<string> | null>();
  if (waiting.length === 0)
    queueMicrotask(() => {
      const batch = waiting;
      waiting = [];
      void readBatch(batch);
    });
  waiting.push({ list, signal, resolve, reject });
  return promise;
};

/** The order the writes still on the device give a list: the last one waiting that the rule takes. */
export const pendingOrder = (
  list: string,
  pending: ReadonlyArray<OutboxRow>,
): ReadonlyArray<string> | undefined => {
  let order: ReadonlyArray<string> | undefined;
  for (const row of pending) {
    if (row.operation !== "list-orders.reorder") continue;
    const input = row.input as { readonly list?: unknown; readonly order?: unknown };
    if (input.list !== list || !Array.isArray(input.order)) continue;
    const names = input.order.filter((name): name is string => typeof name === "string");
    if (orderRefusal(names) === undefined) order = names;
  }
  return order;
};

/** The query key of one list's order. */
export const orderQueryKey = (list: string): ReadonlyArray<unknown> => [
  ...queryKeyOf(listOrdersList, ordersInput([list])),
  list,
];

export interface ListOrdering {
  /** The rows in the list's order (`arrange`); the rows as given while the order is read for the first time. */
  readonly arrange: <T>(rows: ReadonlyArray<T>, keyOf: (row: T) => string) => ReadonlyArray<T>;
  /** Puts the list in this order, whole: kept on the device and sent in turn. Whether the device kept it. */
  readonly reorder: (order: ReadonlyArray<string>) => Promise<boolean>;
  /** The order is read (or could not be, and the rows stand as written). */
  readonly settled: boolean;
}

/** The order of one list as the screen draws it, and the write that changes it. */
export const useListOrder = (list: string): ListOrdering => {
  const owner = useViewer().data?.id;
  const { write } = useSync();
  const queryKey = orderQueryKey(list);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => loadOrder(list, signal),
  });
  const pending = useShownWrites(owner, [queryKey]);
  /* a write of anything else (a check, a title) changes `pending`, not the order: the order stays the same array, so the
     lists drawn from it are not drawn again */
  const kept = useRef<ReadonlyArray<string> | undefined>(undefined);
  const order = useMemo(() => {
    const next = pendingOrder(list, pending) ?? query.data ?? undefined;
    const was = kept.current;
    if (
      was !== undefined &&
      next !== undefined &&
      was.length === next.length &&
      was.every((name, at) => name === next[at])
    )
      return was;
    kept.current = next;
    return next;
  }, [list, pending, query.data]);
  const reorder = useCallback(
    (next: ReadonlyArray<string>) =>
      write("list-orders.reorder", { list, order: [...next], today: todayOf() }),
    [write, list],
  );
  return useMemo(
    () => ({
      arrange: (rows, keyOf) => arrange(rows, order, keyOf),
      reorder,
      settled: query.data !== undefined || query.isError,
    }),
    [order, reorder, query.data, query.isError],
  );
};
