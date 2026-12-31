/**
 * Putting a to-do on a day and a time (`날짜에 놓기`): the one place the ways of it end (a press on a free place of the axis,
 * a row dropped on it, the day's band). A to-do with no day is moved there (it leaves 언젠가) and a toast offers
 * `되돌리기`; one that is on a day already is changed in place. A plan that was put is moved again with `move`, by the id
 * `place` gave. The words that say where it went are said once, here.
 */
import { Effect } from "effect";
import { useMemo } from "react";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { type BrowserOperationError, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { showToast } from "~/shared/ui/index.ts";
import { useScheduleActions } from "./use-schedule-actions.ts";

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
  /**
   * Puts the to-do; resolves the id the plan has on the day (a to-do with no day gets a new one), or `undefined` when the
   * device did not keep it. `moved`: a plan that is on a day already is carried to another one with its trace left behind.
   */
  readonly place: (
    item: PlanItem,
    day: LocalDate,
    at: PutAt | undefined,
    moved?: boolean,
  ) => Promise<string | undefined>;
  /** Moves a plan that was put to another day or time. */
  readonly move: (id: string, day: LocalDate, at: PutAt | undefined) => Promise<boolean>;
  readonly put: (item: PlanItem, day: LocalDate, at: PutAt | undefined) => Promise<boolean>;
}

export const usePutOnDay = (): PutOnDay => {
  const actions = useScheduleActions();
  const { write } = useSync();
  return useMemo(() => {
    const whenOf = (at: PutAt | undefined) =>
      at === undefined ? ({ kind: "allDay" } as const) : ({ kind: "timed", ...at } as const);
    const run = <A>(effect: Effect.Effect<A, BrowserOperationError>): Promise<A> =>
      runBrowser(
        effect.pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      );
    const moveEffect = (id: string, day: LocalDate, at: PutAt | undefined) =>
      Effect.gen(function* () {
        const sent = yield* tryPromise(() => actions.update(id, { on: day, when: whenOf(at) }));
        if (sent) showToast({ message: m.plan_put_toast({ at: placedAt(day, at?.start) }) });
        return sent;
      });
    const placeEffect = (item: PlanItem, day: LocalDate, at: PutAt | undefined, moved = false) =>
      Effect.gen(function* () {
        /* a plan on a day is changed in place, unless it is moved to another day (`moved`): that leaves its `→ 날짜` where it was */
        const carried = item.placement.kind === "someday" || (moved && item.placement.on !== day);
        if (!carried) return (yield* moveEffect(item.id, day, at)) ? item.id : undefined;
        const id = newId("itm");
        const sent = yield* tryPromise(() =>
          actions.promote(item.id, day, {
            quiet: true,
            newId: id,
            seen: item,
            ...(at === undefined ? {} : { when: { kind: "timed", ...at } }),
          }),
        );
        if (!sent) return undefined;
        showToast({
          message: m.plan_put_toast({ at: placedAt(day, at?.start) }),
          action: {
            label: m.common_undo(),
            onClick: () => void write("plan-items.revert-move", { id: item.id, correction: true }),
          },
        });
        return id;
      });
    return {
      place: (item, day, at, moved = false) => run(placeEffect(item, day, at, moved)),
      move: (id, day, at) => run(moveEffect(id, day, at)),
      put: (item, day, at) =>
        run(placeEffect(item, day, at).pipe(Effect.map((id) => id !== undefined))),
    };
  }, [actions, write]);
};
