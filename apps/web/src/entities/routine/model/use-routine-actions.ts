/**
 * The writes a person makes on routines, each a named operation put on the device and sent by the outbox. The screen
 * already shows the result (the overlay applies the waiting write by the domain's rules), so none of these waits for
 * the server. Every write carries `today` of the profile's zone.
 */
import type { RoutineColor } from "@nabom/domain";
import { useMemo } from "react";
import posthog from "posthog-js";
import { posthogEnabled } from "~/routes/__root.tsx";
import { newId } from "~/shared/lib/ids.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useSync } from "~/shared/sync/index.ts";

export interface RoutineActions {
  readonly add: (input: {
    name: string;
    color: RoutineColor;
    days: ReadonlyArray<number>;
  }) => Promise<boolean>;
  readonly revise: (
    id: string,
    patch: { name?: string; color?: RoutineColor; days?: ReadonlyArray<number> },
  ) => Promise<boolean>;
  readonly archive: (id: string) => Promise<boolean>;
  /** The whole order of the active routines, first to last. */
  readonly reorder: (order: ReadonlyArray<string>) => Promise<boolean>;
  /** Sticks the routine on a day that has come; the rule decides whether it is a planned sticker or a bonus. */
  readonly stick: (routineId: string, on: LocalDate) => Promise<boolean>;
  readonly unstick: (stickerId: string) => Promise<boolean>;
  /** The id of the rest that was put on the device, or nothing when it was not. */
  readonly rest: (input: {
    routines: ReadonlyArray<string>;
    from: LocalDate;
    to?: LocalDate;
    reviewOn?: LocalDate;
  }) => Promise<string | undefined>;
  readonly endRest: (restId: string) => Promise<boolean>;
  readonly extendRest: (restId: string, reviewOn: LocalDate) => Promise<boolean>;
}

export const useRoutineActions = (): RoutineActions => {
  const { write } = useSync();
  return useMemo(
    () => ({
      add: async ({ name, color, days }) => {
        const sent = await write("routines.create", {
          id: newId("rtn"),
          name,
          color,
          days: [...days],
          today: todayOf(),
        });
        if (sent && posthogEnabled) posthog.capture("routine_created", { days_count: days.length });
        return sent;
      },
      revise: (id, { name, color, days }) =>
        write("routines.update", {
          id,
          ...(name === undefined ? {} : { name }),
          ...(color === undefined ? {} : { color }),
          ...(days === undefined ? {} : { days: [...days] }),
          today: todayOf(),
        }),
      archive: async (id) => {
        const sent = await write("routines.archive", { id, today: todayOf() });
        if (sent && posthogEnabled) posthog.capture("routine_archived");
        return sent;
      },
      reorder: (order) => write("routines.reorder", { order: [...order], today: todayOf() }),
      stick: async (routineId, on) => {
        const sent = await write("stickers.create", { id: newId("stk"), routineId, on, today: todayOf() });
        if (sent && posthogEnabled) posthog.capture("routine_completed");
        return sent;
      },
      unstick: (stickerId) => write("stickers.delete", { id: stickerId }),
      rest: async ({ routines, from, to, reviewOn }) => {
        const id = newId("rst");
        const sent = await write("rest-periods.create", {
          id,
          routines: [...routines],
          from,
          ...(to === undefined ? {} : { to }),
          ...(reviewOn === undefined ? {} : { reviewOn }),
          today: todayOf(),
        });
        return sent ? id : undefined;
      },
      endRest: (restId) => write("rest-periods.end", { id: restId, today: todayOf() }),
      extendRest: (restId, reviewOn) =>
        write("rest-periods.extend", { id: restId, reviewOn, today: todayOf() }),
    }),
    [write],
  );
};
