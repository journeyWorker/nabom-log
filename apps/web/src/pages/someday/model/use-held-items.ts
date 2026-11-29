import { parentKey } from "@nabom/domain";
import { useMemo } from "react";
import { useChildren, usePlanSnapshot, useUnplaced } from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";

export interface HeldItems {
  /** `loading` until the reads that can name them are in; `gone` when none of `ids` is a to-do that stands any more. */
  readonly status: "loading" | "ready" | "gone";
  readonly items: ReadonlyArray<PlanItem>;
  /** The name of the event a to-do hangs on, by the to-do's id: its title goes after it (`생일 · 선물 고르기`). */
  readonly eventOf: (
    item: PlanItem,
  ) => { readonly title: string; readonly day: string | undefined } | undefined;
}

/**
 * The to-dos the place screen holds, from the ids in its address: those waiting with no day (the list of 할 일) and, when
 * the address names the plan they hang on (`parent`), the ones of it that are on a day already (put again from the plan's
 * page). They are in the order of `ids`; one that was deleted or done meanwhile is not among them.
 */
export function useHeldItems(
  ids: ReadonlyArray<string>,
  parent: string | undefined,
  from: LocalDate | undefined,
): HeldItems {
  const unplaced = useUnplaced();
  const kids = useChildren(parent);
  /* the plans of the day they stand on, for appointments held by a notice (today's are read when there is no `from`, and not used) */
  const day = usePlanSnapshot(from ?? todayOf(), from ?? todayOf());
  return useMemo(() => {
    const read =
      unplaced.read &&
      (parent === undefined || kids.items !== undefined) &&
      (from === undefined || day.status === "success");
    const known = [
      ...(unplaced.waiting ?? []),
      ...(kids.items ?? []),
      ...(from === undefined ? [] : day.snapshot.items),
    ];
    const items = ids.flatMap((id) => {
      const found = known.find((item) => item.id === id);
      return found === undefined ? [] : [found];
    });
    return {
      status: !read ? "loading" : items.length === 0 ? "gone" : "ready",
      items,
      eventOf: (item) => {
        const key = item.parent === undefined ? undefined : parentKey(item.parent);
        const title = key === undefined ? undefined : unplaced.titles?.get(key);
        return key === undefined || title === undefined
          ? undefined
          : { title, day: unplaced.eventDays?.get(key) };
      },
    };
  }, [
    ids,
    parent,
    unplaced.read,
    unplaced.waiting,
    unplaced.titles,
    unplaced.eventDays,
    kids.items,
    from,
    day.status,
    day.snapshot.items,
  ]);
}
