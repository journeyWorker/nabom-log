import { Schema } from "effect";
import { isCalendarDate } from "../calendar.ts";
import { orderRefusal } from "../list-order.ts";
import { accepted, type Decision, refused } from "./decision.ts";
import type { World } from "./state.ts";
import { RowName } from "./values.ts";

/**
 * The lists of the schedule a person puts in order (D100), each by its name: a day's rows (`day:<YYYY-MM-DD>`, the list
 * view and the band of the timetable share it), the someday list (`someday`), the to-dos that hang on one plan or event
 * (`children:<the key they hang by>`) and the days that are coming (`upcoming`, red days among them).
 */
export type ListRef =
  | { readonly kind: "day"; readonly day: string }
  | { readonly kind: "someday" }
  | { readonly kind: "children"; readonly key: string }
  | { readonly kind: "upcoming" };

export const SOMEDAY_LIST = "someday";
export const UPCOMING_LIST = "upcoming";
export const dayList = (day: string): string => `day:${day}`;
export const childrenList = (key: string): string => `children:${key}`;

/** The key of the to-dos of a plan: its first plan's id, or `<seriesId>/<day>` of a day of a repeat. */
const CHILD_KEY = /^(itm_[^/\s]+|ser_[^/\s]+\/\d{4}-\d{2}-\d{2})$/;

/** The list a name names, or nothing for a name of no list. */
export const listOf = (name: string): ListRef | undefined => {
  if (name === SOMEDAY_LIST) return { kind: "someday" };
  if (name === UPCOMING_LIST) return { kind: "upcoming" };
  if (name.startsWith("day:")) {
    const day = name.slice(4);
    return isCalendarDate(day) ? { kind: "day", day } : undefined;
  }
  if (name.startsWith("children:")) {
    const key = name.slice(9);
    return CHILD_KEY.test(key) ? { kind: "children", key } : undefined;
  }
  return undefined;
};

export const ListName = Schema.String.check(
  Schema.makeFilter(
    (name: string) =>
      listOf(name) !== undefined ||
      "someday, upcoming, day:<YYYY-MM-DD> or children:<the key of a plan>",
  ),
);

/** One list's order: the names of its rows, first to last. */
export const ListOrderState = Schema.Struct({ list: ListName, order: Schema.Array(RowName) });
export type ListOrderState = typeof ListOrderState.Type;

export interface ReorderList {
  readonly kind: "reorder-list";
  readonly list: string;
  readonly order: ReadonlyArray<string>;
  readonly today: string;
}

/**
 * A list put in an order: the order is the list's from now on, whole (a later order of the same list takes its place; an
 * order of another list is not touched). A name twice, or more names than a list holds, is refused; a name of no row of
 * the list is kept and passed over where the list is drawn (`arrange`), as the list's rows come and go with repeats,
 * postponements and the days that pass. The same order again changes nothing.
 */
export const decideListOrder = (world: World, command: ReorderList): Decision => {
  const refusal = orderRefusal(command.order);
  if (refusal !== undefined) return refused(refusal);
  const held = world.orders.get(command.list);
  if (
    held !== undefined &&
    held.length === command.order.length &&
    held.every((name, at) => name === command.order[at])
  )
    return accepted();
  const ref = listOf(command.list);
  return accepted({
    type: "schedule/ListReordered",
    subject: { kind: "plan-list", id: command.list },
    occurredAt: ref?.kind === "day" ? ref.day : command.today,
    data: { order: [...command.order] },
  });
};
