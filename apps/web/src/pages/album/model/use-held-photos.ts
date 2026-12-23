/**
 * What photos the album shows during a visit (decisions D40): the first answer that may be drawn is kept until the
 * visit ends, so nothing that lands or goes up meanwhile changes a card's size, adds a card or moves what is under it.
 * A visit ends with the screen, with another month, when 이 달의 한 장 is closed, or when another account signs in:
 * what was held is one person's. The photos the device has of its own are laid over this on the cards
 * (`use-device-cards.ts`).
 */
import { onlineManager } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  useMoments,
  useMonthInsight,
  type MomentsResult,
  type MonthInsightResult,
} from "~/entities/insight/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import type { YearMonth } from "~/shared/lib/dates.ts";

interface Read<Answer> {
  /** What is held on the device, old or not. */
  readonly answer: Answer | undefined;
  /** What may be drawn as things stand: none while an old answer has to be read again. */
  readonly current: Answer | undefined;
  readonly outdated: boolean;
  readonly fetching: boolean;
  readonly failed: boolean;
  readonly refetch: () => void;
}

/** The answer a visit to `month` draws: none until one may be drawn, and then that one for as long as it lasts. */
function useArrival<Answer>(month: YearMonth, read: Read<Answer>): Answer | undefined {
  const visit = `${useViewer().data?.id} ${month}`;
  const online = onlineManager.isOnline();
  /* an old answer is what there is to show when it cannot be read again now */
  const drawable = !read.outdated || (online && !read.failed) ? read.current : read.answer;
  const [held, setHeld] = useState({ visit, answer: drawable });
  if (held.visit !== visit || (held.answer === undefined && drawable !== undefined))
    setHeld({ visit, answer: drawable });
  const answer = held.visit === visit ? (held.answer ?? drawable) : drawable;
  /* a read that is waited for is asked: one that nothing marked old yet, or one a new write called off */
  const ask = answer === undefined && read.outdated && !read.fetching && !read.failed && online;
  const { refetch } = read;
  useEffect(() => {
    if (ask) refetch();
  }, [ask, refetch]);
  return answer;
}

/** The album's cards as the visit holds them. A month read on after that is added under them as it is read. */
export const useHeldMoments = (month: YearMonth): MomentsResult => {
  const live = useMoments(month);
  const held = useArrival(month, {
    answer: live.status === "success" ? { months: live.months, hasMore: live.hasMore } : undefined,
    current:
      live.status === "success" && live.current !== undefined
        ? { months: live.current, hasMore: live.hasMore }
        : undefined,
    outdated: live.outdated,
    fetching: live.fetching,
    failed: live.failed,
    refetch: live.refetch,
  });
  if (held === undefined)
    return {
      ...live,
      months: [],
      hasMore: false,
      status: live.status === "error" ? "error" : "pending",
    };
  const oldest = held.months.at(-1)?.month;
  const older = oldest === undefined ? [] : live.months.filter((each) => each.month < oldest);
  return {
    ...live,
    status: "success",
    months: older.length === 0 ? held.months : [...held.months, ...older],
    hasMore: live.months.length > held.months.length ? live.hasMore : held.hasMore,
  };
};

/** A month's insight as the visit holds it. */
export const useHeldInsight = (
  month: YearMonth,
  include: Parameters<typeof useMonthInsight>[1],
): Pick<MonthInsightResult, "insight" | "status" | "refetch"> => {
  const live = useMonthInsight(month, include);
  const insight = useArrival(month, {
    answer: live.insight,
    current: live.current,
    outdated: live.outdated,
    fetching: live.fetching,
    failed: live.failed,
    refetch: live.refetch,
  });
  return {
    insight,
    status: insight !== undefined ? "success" : live.status === "error" ? "error" : "pending",
    refetch: live.refetch,
  };
};
