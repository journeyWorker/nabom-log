import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useMonthInsight, useMoments, type MomentsResult } from "~/entities/insight/index.ts";
import { rereadEmotions, useEmotions } from "~/entities/day-record/index.ts";
import { useRoutines } from "~/entities/routine/index.ts";
import type { Entry } from "~/entities/plan-item/index.ts";
import { firstFailure, type Insight, type ReadFailure } from "~/shared/api/index.ts";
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
  /** A read of the three failed, and why (`readFailureOf`). */
  readonly stale: ReadFailure | undefined;
  /** The month names emotions the list read on this device does not hold (added elsewhere, or after it was read): the list is read again, and the card waits for it. */
  readonly moodsNaming: boolean;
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
  /* an emotion the person added after this device read the list is not in it: the names are asked again once for what is missing, and the card is held meanwhile, not drawn with a bare circle and no name */
  const missing = (read.insight?.moods ?? [])
    .filter((row) => !emotions.byId.has(row.emotionId))
    .map((row) => row.emotionId)
    .join(",");
  /* what was missing when the list was last read again: set once that read is over (at once with no connection) */
  const [answered, setAnswered] = useState<string | undefined>(undefined);
  const due = missing !== "" && answered !== missing && emotions.status !== "pending";
  const client = useQueryClient();
  useEffect(() => {
    if (due) void rereadEmotions(client).then(() => setAnswered(missing));
  }, [due, missing, client]);
  const moodsNaming = missing !== "" && (answered !== missing || emotions.fetching);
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
      moodsNaming,
      stale: firstFailure(read.stale, routines.stale, emotions.stale),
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
