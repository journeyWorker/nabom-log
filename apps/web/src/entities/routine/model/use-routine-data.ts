import { useQuery } from "@tanstack/react-query";
import { Duration } from "effect";
import { useMemo } from "react";
import type { RestRow, RoutineState, RoutineWorld, StickerState } from "@nabom/domain";
import {
  callAll,
  MONTH_FRESH,
  MONTH_GC,
  queryKeyOf,
  restPeriodsList,
  routinesList,
  stickersList,
  type ListInput,
  type Page,
  type ReadOperation,
  firstFailure,
  readFailureOf,
  type ReadFailure,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";
import { applyPending } from "./overlay.ts";
import { RESTS_INPUT, ROUTINES_INPUT, stickersInput } from "./queries.ts";

/** The routines, their days off and the stickers, as the screen shows them: the server's answer and the waiting writes. */
export interface RoutineData {
  /** Every routine, archived ones too, in the person's order. */
  readonly routines: ReadonlyArray<RoutineState>;
  readonly rests: ReadonlyArray<RestRow>;
  /** The stickers of the asked month and of this month (what a change's first day is decided on). */
  readonly stickers: ReadonlyArray<StickerState>;
  /** The same rows, keyed as the rules read them (`decideRoutine`, `isPlannedDay`, `moreCandidates`). */
  readonly world: RoutineWorld;
}

export type ReadStatus = "pending" | "error" | "success";

export interface RoutineDataResult {
  readonly data: RoutineData;
  readonly status: ReadStatus;
  /** Why a read failed (`readFailureOf`: no answer came, or the server answered with a failure); what was read before is what is shown, if anything. */
  readonly stale: ReadFailure | undefined;
  /** A read of the rows is on its way. */
  readonly fetching: boolean;
  readonly refetch: () => void;
}

const EMPTY: ReadonlyArray<never> = [];

const byOrder = (a: RoutineState, b: RoutineState): number =>
  a.order - b.order || (a.id < b.id ? -1 : 1);

const listQuery = <Item>(operation: ReadOperation<ListInput, Page<Item>>, input: ListInput) => ({
  queryKey: queryKeyOf(operation, input),
  queryFn: ({ signal }: { readonly signal: AbortSignal }) => callAll(operation, input, signal),
  placeholderData: (previous: Page<Item> | undefined) => previous,
});

/**
 * Every routine and rest period, and the stickers of `month` (and of this month, which a change to a routine is decided
 * on): the rows the rules need to say which days are occurrences. The waiting writes are applied on top by the
 * domain's own rules.
 */
export const useRoutineData = (
  month: YearMonth,
  options: { readonly enabled?: boolean } = {},
): RoutineDataResult => {
  const enabled = options.enabled ?? true;
  const viewer = useViewer();
  const current = monthOf(todayOf());
  const other = current !== month;
  const routines = useQuery(listQuery(routinesList, ROUTINES_INPUT));
  const rests = useQuery(listQuery(restPeriodsList, RESTS_INPUT));
  const asked = useQuery({
    ...listQuery(stickersList, stickersInput(month)),
    enabled,
    gcTime: Duration.toMillis(MONTH_GC),
    staleTime: Duration.toMillis(MONTH_FRESH),
  });
  const now = useQuery({
    ...listQuery(stickersList, stickersInput(current)),
    enabled: other && enabled,
    gcTime: Duration.toMillis(MONTH_GC),
    staleTime: Duration.toMillis(MONTH_FRESH),
  });
  /* the writes the reads lack: those waiting to go, and those the server applied after the oldest of the reads was asked
     (this month's stickers are one of them only when another month is shown) */
  const pending = useShownWrites(viewer.data?.id, [
    queryKeyOf(routinesList, ROUTINES_INPUT),
    queryKeyOf(restPeriodsList, RESTS_INPUT),
    queryKeyOf(stickersList, stickersInput(month)),
    ...(other ? [queryKeyOf(stickersList, stickersInput(current))] : []),
  ]);

  const data = useMemo((): RoutineData => {
    const stickers = [
      ...(asked.data?.items ?? EMPTY),
      ...(other ? (now.data?.items ?? EMPTY) : EMPTY),
    ];
    const world = applyPending(
      routines.data?.items ?? EMPTY,
      rests.data?.items ?? EMPTY,
      stickers,
      pending,
    );
    return {
      routines: [...world.routines.values()].sort(byOrder),
      rests: [...world.rests.values()],
      stickers: [...world.stickers.values()],
      world,
    };
  }, [routines.data, rests.data, asked.data, now.data, pending, other]);

  const queries = [routines, rests, asked];
  const failed = queries.some((query) => query.isError);
  const ready = queries.every((query) => query.data !== undefined);
  return {
    data,
    status: ready ? "success" : failed ? "error" : "pending",
    stale: firstFailure(...queries.map(readFailureOf)),
    fetching: queries.some((query) => query.isFetching),
    refetch: () => {
      for (const query of other ? [...queries, now] : queries) void query.refetch();
    },
  };
};

/** The routines (archived ones too, for the names on past stickers) and nothing else of the rows. */
export const useRoutines = (): {
  readonly routines: ReadonlyArray<RoutineState>;
  readonly byId: ReadonlyMap<string, RoutineState>;
  readonly status: ReadStatus;
  readonly stale: ReadFailure | undefined;
  readonly fetching: boolean;
  readonly refetch: () => void;
} => {
  const { data, status, stale, fetching, refetch } = useRoutineData(monthOf(todayOf()));
  const byId = useMemo(
    () => new Map(data.routines.map((routine) => [routine.id, routine])),
    [data.routines],
  );
  return { routines: data.routines, byId, status, stale, fetching, refetch };
};
