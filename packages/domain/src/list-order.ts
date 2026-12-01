/**
 * The order a person gives a list (D100): the names of its rows, first to last, as one fact. Every list is ordered the
 * same way, by the server, the web and the CLI alike: the rows the order names stand first in its order, and every other
 * row after them in the list's own order (the order they were written, or for the coming days the nearest first). A
 * name that is not a row of the list is passed over, so an order is never refused for a row that was added, removed,
 * postponed or came from a repeat while it was being made.
 */

/** The most rows an order names. */
export const MAX_ORDER_ROWS = 500;

/** Why an order is not taken: a name in it twice, or more names than a list holds. */
export type OrderRefusal = "order-repeats" | "order-too-long";

export const orderRefusal = (order: ReadonlyArray<string>): OrderRefusal | undefined =>
  order.length > MAX_ORDER_ROWS
    ? "order-too-long"
    : new Set(order).size !== order.length
      ? "order-repeats"
      : undefined;

/**
 * The rows in the order: the ones it names first, in its order, then the rest as `rows` has them. A name of no row is
 * passed over; with no order the rows are as they are.
 */
export const arrange = <T>(
  rows: ReadonlyArray<T>,
  order: ReadonlyArray<string> | undefined,
  keyOf: (row: T) => string,
): ReadonlyArray<T> => {
  if (order === undefined || order.length === 0) return rows;
  const byKey = new Map(rows.map((row) => [keyOf(row), row] as const));
  const first: Array<T> = [];
  const named = new Set<string>();
  for (const key of order) {
    const row = byKey.get(key);
    if (row === undefined || named.has(key)) continue;
    named.add(key);
    first.push(row);
  }
  return first.length === 0 ? rows : [...first, ...rows.filter((row) => !named.has(keyOf(row)))];
};

/**
 * The order of a whole list after a part of it was put in a new order: `whole` is the list as it stands, `after` the part
 * a screen shows, in its new order. The rows the screen does not show keep their places and their order; the places of
 * the rows it shows are filled with them in their new order.
 */
export const reorderPart = (
  whole: ReadonlyArray<string>,
  after: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const shown = new Set(after);
  const next = after.filter((key) => whole.includes(key));
  let at = 0;
  return whole.map((key) => (shown.has(key) ? (next[at++] ?? key) : key));
};
