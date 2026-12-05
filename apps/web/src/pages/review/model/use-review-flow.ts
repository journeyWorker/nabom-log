import { useRouter, type RouterHistory } from "@tanstack/react-router";
import { useLayoutEffect, useState } from "react";
import { useDayPhotos, useDayRecord } from "~/entities/day-record/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useDayStickers, type DaySticker } from "./use-day-stickers.ts";

/** The five steps of the look back, in the order they come: what was done, the emotion, the line, the diary with the photos, the day's one card. */
export type Step = "today" | "mood" | "line" | "diary" | "card";

export interface ReviewFlow {
  /** The reads that say where the flow begins have an answer: nothing is drawn of a step before. */
  readonly ready: boolean;
  /** The day could not be read at all (online, nothing held for it): the page says so, with a way to read again. */
  readonly failed: boolean;
  readonly reload: () => void;
  readonly step: Step;
  /** Where the step stands among the steps this look back has (1 for the first) and how many it has: the head says `1/4`. */
  readonly position: { readonly of: number; readonly total: number };
  readonly stickers: ReadonlyArray<DaySticker>;
  /** The card was reached by `다음` from the diary, not by opening a day that was already written. */
  readonly fresh: boolean;
  /** The step after this one in the order. */
  readonly next: () => void;
  /** To a step of the card's choosing (a face, a line, a diary pressed to change it); the way back returns here. */
  readonly go: (step: Step) => void;
  /** One step back along the way the person came; false when there is none (the flow's first step: the page is left). */
  readonly back: () => boolean;
}

/** Where the flow is: the step and the steps visited before it, for the way back. */
interface At {
  readonly step: Step;
  readonly trail: ReadonlyArray<Step>;
  readonly today: boolean;
}

/** The position belongs to this visit, not to every visit to the same date. */
const KEPT = "review";

/** The steps in their order; a day with nothing stuck has no first. */
const STEPS: ReadonlyArray<Step> = ["today", "mood", "line", "diary", "card"];
const isStep = (value: unknown): value is Step =>
  typeof value === "string" && (STEPS as ReadonlyArray<string>).includes(value);

/** The position of the current entry survives reload and returning from another screen. */
const keptAt = (state: object): At | undefined => {
  const kept: unknown = KEPT in state ? (state as Record<string, unknown>)[KEPT] : undefined;
  if (
    typeof kept !== "object" ||
    kept === null ||
    !("step" in kept) ||
    !("trail" in kept) ||
    !("today" in kept)
  )
    return undefined;
  const { step, trail, today } = kept;
  return isStep(step) && Array.isArray(trail) && trail.every(isStep) && typeof today === "boolean"
    ? { step, trail, today }
    : undefined;
};

function keepAt(history: RouterHistory, at: At): void {
  const { href, state } = history.location;
  history.replace(href, { ...state, [KEPT]: at }, { ignoreBlocker: true });
  // Flush before an immediate reload or a navigation pushes a different entry.
  history.flush();
}

/**
 * Where the look back is and how it moves. A day with something stuck on it begins at what was done, a day with nothing
 * stuck at the emotion, and a day whose emotion is already left at its card (the person comes to change it). `next`
 * follows the order; `go` jumps; `back` returns along the steps that were visited, so after a jump from the card the way
 * back is the card, not the step before the jump in the order.
 */
export function useReviewFlow(date: LocalDate, online: boolean): ReviewFlow {
  const record = useDayRecord(date, { fresh: true });
  const { pending, stickers } = useDayStickers(date);
  const photos = useDayPhotos(date);
  const router = useRouter();
  const { history } = router;
  const { pathname } = router.state.location;
  const [at, setAt] = useState<At | undefined>(() => keptAt(history.location.state));
  const [ready, setReady] = useState(false);
  const first = record.record.mood !== undefined ? "card" : stickers.length > 0 ? "today" : "mood";
  const step = at?.step ?? first;
  const failed = online && record.status === "error";
  // Wait for the day, and for photos only when the card will be drawn first (D40).
  const waiting =
    online && (!record.heard || pending || (step === "card" && photos.status === "pending"));
  if (!ready && !waiting && !failed) {
    if (at === undefined) setAt({ step: first, trail: [], today: stickers.length > 0 });
    setReady(true);
  }
  useLayoutEffect(() => {
    if (
      ready &&
      !failed &&
      at !== undefined &&
      history.location.pathname === pathname &&
      keptAt(history.location.state) === undefined
    )
      keepAt(history, at);
  }, [at, failed, ready, history, pathname]);

  const order = at?.today === true ? STEPS : STEPS.slice(1);
  const put = (position: At): void => {
    if (failed || history.location.pathname !== pathname) return;
    setAt(position);
    keepAt(history, position);
  };
  const move = (to: Step): void => {
    if (at !== undefined) put({ ...at, step: to, trail: [...at.trail, at.step] });
  };
  return {
    ready,
    failed,
    reload: record.refetch,
    step,
    position: { of: Math.max(1, order.indexOf(step) + 1), total: order.length },
    stickers,
    fresh: step === "card" && at?.trail.at(-1) === "diary",
    next: () => {
      const after = order[order.indexOf(step) + 1];
      if (after !== undefined) move(after);
    },
    go: move,
    back: () => {
      const before = at?.trail.at(-1);
      if (at === undefined || before === undefined) return false;
      put({ ...at, step: before, trail: at.trail.slice(0, -1) });
      return true;
    },
  };
}
