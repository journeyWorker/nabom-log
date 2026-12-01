import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  applyPending,
  somedayDoneEntries,
  somedayEntries,
  WAITING_INPUT,
  type Snapshot,
} from "~/entities/plan-item/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { callAll, queryKeyOf } from "~/shared/api/index.ts";
import { planItemsList, type Category } from "~/shared/api/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";

/** A to-do with no day as the list draws it; `from` is the day it was put off from, when it came from a day. */
export interface SomedayItem {
  readonly id: string;
  readonly title: string;
  readonly category: Category;
  readonly memo?: string;
  readonly from?: LocalDate;
  /** Done where it is (D69): it has no day and stays on the list. */
  readonly done: boolean;
}

/**
 * The plans waiting in 언젠가, in the order they were put there (the one waiting longest first), with the writes
 * still on the device, and those the server applied since it was read, applied on top.
 */
export const useSomedayItems = () => {
  const owner = useViewer().data?.id;
  const queryKey = queryKeyOf(planItemsList, WAITING_INPUT);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => callAll(planItemsList, WAITING_INPUT, signal),
  });
  /* the writes the read lacks: those waiting to go, and those the server applied after it was asked */
  const pending = useShownWrites(owner, [queryKey]);

  const items = useMemo((): ReadonlyArray<SomedayItem> | undefined => {
    if (query.data === undefined) return undefined;
    const today = todayOf();
    const base: Snapshot = { items: query.data.items, occurrences: [], series: [] };
    const shown = applyPending(base, pending, { today, from: today, to: today });
    return [
      ...somedayEntries(shown).map((row): SomedayItem => ({ ...row, done: false })),
      ...somedayDoneEntries(shown).map((row): SomedayItem => ({ ...row, done: true })),
    ].toSorted((a, b) => a.id.localeCompare(b.id));
  }, [query.data, pending]);

  return { items, isError: query.isError, retry: () => void query.refetch() };
};
