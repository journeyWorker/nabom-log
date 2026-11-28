/**
 * Putting a to-do on a day and a time (`날짜에 놓기`): the one place the three ways of it end (the small sheet, a press on a
 * free place of the axis, a row dropped on it). A to-do with no day is moved there (it leaves 언젠가); one that is on a day
 * already is changed in place. The words that say where it went, with `되돌리기`, are said once, here.
 */
import { useMemo } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { showToast } from "~/shared/ui/index.ts";
import { useSync } from "~/shared/sync/index.ts";

/** What a to-do is put at: a time of the day, or none (it is on the day, in the band of what has no time). */
export interface PutAt {
  readonly start: string;
  readonly end: string;
}

/** `12/5 토 오후 2:00`, or `12/5 토` for a to-do with no time. */
export const placedAt = (day: LocalDate, start: string | undefined): string =>
  start === undefined
    ? formatShortWeekday(day)
    : m.plan_todo_at({ date: formatShortWeekday(day), time: formatClock(start) });

export interface PutOnDay {
  readonly put: (item: PlanItem, day: LocalDate, at: PutAt | undefined) => Promise<boolean>;
}

export const usePutOnDay = (): PutOnDay => {
  const actions = useScheduleActions();
  const { write } = useSync();
  return useMemo(
    () => ({
      put: async (item, day, at) => {
        const when =
          at === undefined ? undefined : ({ kind: "timed", start: at.start, end: at.end } as const);
        const said = (): void =>
          showToast({ message: m.plan_put_toast({ at: placedAt(day, at?.start) }) });
        if (item.placement.kind === "someday") {
          const sent = await actions.promote(item.id, day, {
            quiet: true,
            seen: item,
            ...(when === undefined ? {} : { when }),
          });
          if (sent)
            showToast({
              message: m.plan_put_toast({ at: placedAt(day, at?.start) }),
              action: {
                label: m.common_undo(),
                onClick: () =>
                  void write("plan-items.revert-move", { id: item.id, correction: true }),
              },
            });
          return sent;
        }
        const sent = await actions.update(item.id, {
          on: day,
          when: when ?? { kind: "allDay" },
        });
        if (sent) said();
        return sent;
      },
    }),
    [actions, write],
  );
};
