/**
 * The order a person gave a list of the schedule (D100): a day's rows (`day:<date>`, the list and the band of the timetable
 * alike), the someday list, the to-dos of one plan (`children:<key>`) and the days that are coming (`upcoming`). The server's
 * answer with the orders still on the device drawn on top: an order is one write of the whole list, so the last one waiting
 * is the list's order; one the rule refuses (a name twice) changes nothing here, as the server refuses it too. The rows are
 * put in it by `arrange` (`@nabom/domain`), the server's and the CLI's own rule.
 */
import { arrange, orderRefusal } from "@nabom/domain";
import { useQuery } from "@tanstack/react-query";
import { Effect, Option, Schema } from "effect";
import { useCallback, useMemo, useState } from "react";
import {
  callAll,
  listOrdersList,
  queryKeyOf,
  readTogether,
  type ListInput,
  type Page,
} from "~/shared/api/index.ts";
import type { ListOrder } from "@nabom/contract";
import { useViewer } from "~/shared/auth/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { useShownWrites, type OutboxRow } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { useSync } from "~/shared/sync/index.ts";

/** What `list-orders.list` is asked for the orders of some lists. */
export const ordersInput = (lists: ReadonlyArray<string>): ListInput => ({
  where: { list: { $in: [...lists] } },
  limit: 200,
});

/**
 * The order of one list, read with the ones of every list asked for in the same turn (a screen of a day, its someday list
 * and its plans' to-dos is one read). `null` is a list no order was given.
 */
const loadOrder = readTogether(
  (lists: ReadonlyArray<string>, signal) =>
    runBrowser(
      Effect.gen(function* () {
        const page: Page<ListOrder> = yield* tryPromise(() =>
          callAll(listOrdersList, ordersInput(lists), signal),
        );
        return new Map(page.items.map((each) => [each.list, each.order] as const));
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    ),
  (byList, list): ReadonlyArray<string> | null => byList.get(list) ?? null,
);

/** A waiting `list-orders.reorder`, as the device's store kept it: names that are no text are passed over. */
const decodeReorder = Schema.decodeUnknownOption(
  Schema.Struct({ list: Schema.String, order: Schema.Array(Schema.Unknown) }),
);

/** The order the writes still on the device give a list: the last one waiting that the rule takes. */
export const pendingOrder = (
  list: string,
  pending: ReadonlyArray<OutboxRow>,
): ReadonlyArray<string> | undefined => {
  let order: ReadonlyArray<string> | undefined;
  for (const row of pending) {
    if (row.operation !== "list-orders.reorder") continue;
    const input = Option.getOrUndefined(decodeReorder(row.input));
    if (input === undefined || input.list !== list) continue;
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
  const next = useMemo(
    () => pendingOrder(list, pending) ?? query.data ?? undefined,
    [list, pending, query.data],
  );
  /* a write of anything else (a check, a title) changes `pending`, not the order: the order stays the same array, so the
     lists drawn from it are not drawn again */
  const [order, setOrder] = useState(next);
  if (
    order !== next &&
    (order === undefined ||
      next === undefined ||
      order.length !== next.length ||
      order.some((name, at) => name !== next[at]))
  )
    setOrder(next);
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
