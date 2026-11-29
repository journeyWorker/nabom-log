import { useMemo } from "react";
import { useHolidays } from "~/entities/holiday/index.ts";
import { datedEntries, usePlanSnapshot } from "~/entities/plan-item/index.ts";
import { addDays, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { UPCOMING_DAYS, upcomingOf, type UpcomingDay } from "./upcoming.ts";

export interface UpcomingDays {
  readonly days: ReadonlyArray<UpcomingDay>;
  /** The plans of the stretch: `error` when they could not be read (the red days alone are not a list). */
  readonly status: "pending" | "error" | "success";
  readonly refetch: () => void;
}

/** The days that are coming, with the writes waiting on the device applied (`upcomingOf` on the next {@link UPCOMING_DAYS} days). */
export const useUpcomingDays = (): UpcomingDays => {
  const today = todayOf();
  const last = addDays(today, UPCOMING_DAYS);
  const { snapshot, status, refetch } = usePlanSnapshot(today, last);
  const here = useHolidays(monthOf(today));
  const later = useHolidays(monthOf(last));
  const days = useMemo(() => {
    const holidays = new Map([...here.byDay, ...later.byDay]);
    return upcomingOf(today, datedEntries(snapshot), holidays);
  }, [today, snapshot, here.byDay, later.byDay]);
  return { days, status, refetch };
};
