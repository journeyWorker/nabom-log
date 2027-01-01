import { Duration } from "effect";
import { useMemo } from "react";
import { useHolidays } from "~/entities/holiday/index.ts";
import { UPCOMING_LIST } from "@nabom/domain";
import {
  datedEntries,
  useListOrder,
  usePlanSnapshot,
  type ListOrdering,
} from "~/entities/plan-item/index.ts";
import { addDays, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { UPCOMING_WINDOW, upcomingOf, type UpcomingDay } from "./upcoming.ts";

export interface UpcomingDays {
  /** The days in date order, the nearest first: what the calendar's head counts (`D-n`), whatever the order. */
  readonly days: ReadonlyArray<UpcomingDay>;
  /** The days in the person's order (D100): the ones it does not name after them, nearest first. */
  readonly ordered: ReadonlyArray<UpcomingDay>;
  /** The order of the days that are coming: one list for the calendar's sheet and the 할 일 tab's group. */
  readonly order: ListOrdering;
  /** The plans of the stretch: `error` when they could not be read (the red days alone are not a list). */
  readonly status: "pending" | "error" | "success";
  readonly refetch: () => void;
}

/** The days that are coming, with the writes waiting on the device applied (`upcomingOf` on the next {@link UPCOMING_WINDOW}). */
export const useUpcomingDays = (): UpcomingDays => {
  const today = todayOf();
  const last = addDays(today, Duration.toDays(UPCOMING_WINDOW));
  const { snapshot, status, refetch } = usePlanSnapshot(today, last);
  const here = useHolidays(monthOf(today));
  const later = useHolidays(monthOf(last));
  const days = useMemo(() => {
    const holidays = new Map([...here.byDay, ...later.byDay]);
    return upcomingOf(today, datedEntries(snapshot), holidays);
  }, [today, snapshot, here.byDay, later.byDay]);
  const order = useListOrder(UPCOMING_LIST);
  const ordered = useMemo(() => order.arrange(days, (day) => day.key), [order, days]);
  return {
    days,
    ordered,
    order,
    status: order.settled ? status : status === "error" ? "error" : "pending",
    refetch,
  };
};
