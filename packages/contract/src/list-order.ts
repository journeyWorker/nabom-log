import {
  Day,
  ListName,
  ListOrderState,
  MAX_ORDER_ROWS,
  type OrderRefusal,
  RowName,
} from "@nabom/domain";
import { Schema } from "effect";

/**
 * The order of one list (D100): its name and the names of its rows, first to last. A list is named `day:<YYYY-MM-DD>` (the
 * day's rows, in the list and in the band of the timetable alike), `someday`, `children:<key>` (the to-dos that hang on one
 * plan or event: the first plan's id, or `<seriesId>/<day>`) or `upcoming` (the days that are coming, red days among them).
 * A list no order was given is in its own order: the order its rows were written, the nearest day first for `upcoming`.
 */
export const ListOrder = ListOrderState;
export type ListOrder = typeof ListOrder.Type;

/**
 * A list put in this order, whole: it takes the place of the list's order before (the last one sent is the one kept; another
 * list's is not touched). A name twice or more than 500 names are refused. A name of no row of the list is passed over, and a
 * row the order leaves out (written after the order was made, put on the day by a postponement, a day of a repeat) stands after
 * the ones it names, in the list's own order.
 */
export const ReorderList = Schema.Struct({
  list: ListName,
  order: Schema.Array(RowName),
  today: Day,
});
export type ReorderList = typeof ReorderList.Type;

/** What a refused order is told, the same words for every list. */
export const ORDER_REFUSAL_MESSAGES: Readonly<Record<OrderRefusal, string>> = {
  "order-repeats": "the order names a row twice: name each row once",
  "order-too-long": `the order names more than ${MAX_ORDER_ROWS} rows`,
};
