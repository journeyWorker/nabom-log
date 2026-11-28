import { useQuery } from "@tanstack/react-query";
import {
  call,
  daysList,
  photosList,
  planItemsList,
  queryKeyOf,
  routinesList,
  type ListInput,
} from "~/shared/api/index.ts";

const ONE: ListInput = { limit: 1 };

/** Whether this is the account's very first month: yes, no, or not known yet (a read is still on its way, or failed). */
export type FirstMonth = "yes" | "no" | "unknown";

/**
 * Whether this is the account's very first month: nothing of the person's is on it, no plan, no routine, no day with a
 * mood, a line or a diary, no photo (the emotions' eight are not the person's own). It is asked only when the month on
 * screen is empty, one row of each is enough, and until all four are read, or when one cannot be, it is not `yes`: a
 * screen does not offer the start of an account to one that is not. `unknown` lets the screen keep the place of the
 * offer while the reads are on their way, so the month does not change its size when they land.
 */
export const useFirstMonth = (monthEmpty: boolean): FirstMonth => {
  const plans = useQuery({
    queryKey: queryKeyOf(planItemsList, ONE),
    queryFn: ({ signal }) => call(planItemsList, ONE, signal),
    enabled: monthEmpty,
  });
  const routines = useQuery({
    queryKey: queryKeyOf(routinesList, ONE),
    queryFn: ({ signal }) => call(routinesList, ONE, signal),
    enabled: monthEmpty,
  });
  const days = useQuery({
    queryKey: queryKeyOf(daysList, ONE),
    queryFn: ({ signal }) => call(daysList, ONE, signal),
    enabled: monthEmpty,
  });
  const photos = useQuery({
    queryKey: queryKeyOf(photosList, ONE),
    queryFn: ({ signal }) => call(photosList, ONE, signal),
    enabled: monthEmpty,
  });
  if (!monthEmpty) return "no";
  const reads = [plans, routines, days, photos];
  if (reads.some((read) => read.isError || (read.data?.items.length ?? 0) > 0)) return "no";
  return reads.every((read) => read.data !== undefined) ? "yes" : "unknown";
};
