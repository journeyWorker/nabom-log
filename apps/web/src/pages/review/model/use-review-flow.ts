import { useState } from "react";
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
  const written = record.record.mood !== undefined;
  /* online, what an earlier visit left on the device is not what the day holds (an emotion taken back elsewhere would still start the flow at the card): nothing begins before the server has answered. A day that opens at its card waits for its photos too: the card is drawn once with its pile, so a pile that comes later does not push the diary's lines down (D40). With no connection the answer does not come, and the flow begins with what the device holds (the day is written there and goes up later) */
  const waiting = online && (!record.heard || pending || (written && photos.status === "pending"));
  const [began, setBegan] = useState<{ first: Step; today: boolean } | undefined>(undefined);
  /* where the flow begins is decided once, when what it stands on is read: choosing the emotion must not move the start to the card, and a read going again must not take the screen away */
  if (began === undefined && !waiting)
    setBegan({
      first: written ? "card" : stickers.length > 0 ? "today" : "mood",
      today: stickers.length > 0,
    });
  const [at, setAt] = useState<{ step: Step; trail: ReadonlyArray<Step> } | undefined>(undefined);
  const step = at?.step ?? began?.first ?? "mood";
  const order: ReadonlyArray<Step> =
    began?.today === true
      ? ["today", "mood", "line", "diary", "card"]
      : ["mood", "line", "diary", "card"];
  const move = (to: Step): void => setAt({ step: to, trail: [...(at?.trail ?? []), step] });
  return {
    ready: began !== undefined,
    failed: online && record.status === "error",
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
      setAt({ step: before, trail: at.trail.slice(0, -1) });
      return true;
    },
  };
}
