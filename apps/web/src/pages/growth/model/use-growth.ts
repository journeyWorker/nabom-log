import { useMonthInsight, useMoments, type MomentsResult } from "~/entities/insight/index.ts";
import { useEmotions } from "~/entities/day-record/index.ts";
import { useRoutines } from "~/entities/routine/index.ts";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { Insight } from "~/shared/api/index.ts";
import type { YearMonth } from "~/shared/lib/dates.ts";
import { useRecovered } from "./use-recovered.ts";

type Reads = ReturnType<typeof useMonthInsight>["status"];

/** What the cards of a month are made of: the server's count, the routines and emotions it is named with, the plans taken up again. */
export interface Cards {
  readonly insight: Insight | undefined;
  readonly routines: ReturnType<typeof useRoutines>;
  readonly emotions: ReturnType<typeof useEmotions>;
  readonly recovered: ReadonlyArray<Entry>;
  /** The worst of the three reads a card may be made of: one that failed fails the screen, one still going keeps the frames. */
  readonly status: Reads;
  readonly insightStatus: Reads;
  /** A read of the three could not be made for want of a connection (`readCouldNotBeMade`). */
  readonly stale: boolean;
  /** A read of the month or of the routines is on its way. */
  readonly fetching: boolean;
  /** Reads again every read that failed. */
  readonly retry: () => void;
}

/** Every read of the growth tab, made once here so the screen can say one thing when one cannot be read. */
export const useGrowth = (
  month: YearMonth,
): { readonly cards: Cards; readonly moments: MomentsResult } => {
  const read = useMonthInsight(month, ["routines", "moods"]);
  const routines = useRoutines();
  const emotions = useEmotions();
  const recovered = useRecovered(month);
  const moments = useMoments(month);
  const statuses = [read.status, routines.status, emotions.status];
  const status: Reads = statuses.includes("error")
    ? "error"
    : statuses.includes("pending")
      ? "pending"
      : "success";
  return {
    cards: {
      insight: read.insight,
      routines,
      emotions,
      recovered,
      status,
      insightStatus: read.status,
      stale: read.stale || routines.stale || emotions.stale,
      fetching: read.fetching || routines.fetching,
      retry: () => {
        read.refetch();
        routines.refetch();
        emotions.refetch();
      },
    },
    moments,
  };
};
