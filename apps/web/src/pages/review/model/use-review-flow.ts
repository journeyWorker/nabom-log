import { useRouter, type RouterHistory } from "@tanstack/react-router";
import { useDeferredValue, useLayoutEffect, useRef, useState } from "react";
import { REVIEW_OPENER, useDayPhotos, useDayRecord } from "~/entities/day-record/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { screenBefore, screenIndex } from "~/shared/lib/history/index.ts";
import { openerState } from "~/shared/lib/opener-focus.ts";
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
  /** Jump back from the card to the requested step. */
  readonly go: (step: Step) => void;
  /** Go one step back; false at the first step, where the shell closes the review instead. */
  readonly back: () => boolean;
  /** Skip the steps to close the review with ×, 닫기 or Esc. */
  readonly close: () => boolean;
}

/** Each step has a browser history entry. The order is fixed for the duration of the visit. */
interface At {
  readonly step: Step;
  readonly today: boolean;
  readonly fresh: boolean;
}

/**
 * A close that was asked for, by the places of the screens in the history (`screenIndex`: a layer over the step, a photo
 * large, may have its entry there still): the step it was asked on and the screen it goes to, the one the look back was
 * opened from.
 */
interface Closing {
  readonly from: number;
  readonly to: number;
  /** The history has left the step the close was asked on. */
  moved: boolean;
  /** A move past `to` was just refused: the history is where it was before that move. */
  refused: boolean;
  /** Takes the refusal off the history. */
  readonly letGo: () => void;
}

/** The position belongs to this visit, not to every visit to the same date. */
const KEPT = "review";

/** The steps in their order; a day with nothing stuck has no first. */
const STEPS: ReadonlyArray<Step> = ["today", "mood", "line", "diary", "card"];
const WITHOUT_STICKERS = STEPS.slice(1);
const isStep = (value: unknown): value is Step =>
  typeof value === "string" && (STEPS as ReadonlyArray<string>).includes(value);

/** The position of the current entry survives reload and returning from another screen. */
const keptAt = (state: object): At | undefined => {
  const kept: unknown = KEPT in state ? (state as Record<string, unknown>)[KEPT] : undefined;
  if (
    typeof kept !== "object" ||
    kept === null ||
    !("step" in kept) ||
    !("fresh" in kept) ||
    !("today" in kept)
  )
    return undefined;
  const { step, today, fresh } = kept;
  return isStep(step) && typeof today === "boolean" && typeof fresh === "boolean"
    ? { step, today, fresh }
    : undefined;
};

function keepAt(history: RouterHistory, href: string, at: At, replace = false): void {
  if (replace)
    history.replace(href, { ...history.location.state, [KEPT]: at }, { ignoreBlocker: true });
  else history.push(href, { [KEPT]: at }, { ignoreBlocker: true });
  // Flush each entry before adding another or allowing an immediate reload.
  history.flush();
}

/** Give a reopened card the same predecessor entries as a card reached by Next. */
function openAt(history: RouterHistory, order: ReadonlyArray<Step>, first: Step, date: LocalDate) {
  const { href } = history.location;
  const hasOpener = screenBefore(history);
  if (!hasOpener) {
    history.replace(`/day/${date}`, openerState(REVIEW_OPENER)({}), { ignoreBlocker: true });
    history.flush();
  }
  for (const [index, step] of order.entries()) {
    keepAt(
      history,
      href,
      { step, today: order[0] === "today", fresh: false },
      index === 0 && hasOpener,
    );
    if (step === first) break;
  }
}

/** The header arrow and the device Back traverse the same ordered entries. */
export function useReviewFlow(date: LocalDate, online: boolean): ReviewFlow {
  const record = useDayRecord(date, { fresh: true });
  const { pending, stickers } = useDayStickers(date);
  const photos = useDayPhotos(date);
  const router = useRouter();
  const { history } = router;
  const { pathname } = router.state.location;
  const [at, setAt] = useState<At | undefined>(() => keptAt(history.location.state));
  /* kept for as long as the look back is drawn */
  const closing = useRef<Closing | undefined>(undefined);
  useLayoutEffect(() => () => closing.current?.letGo(), []);
  const [ready, setReady] = useState(false);
  /* false in the first frame, which is drawn pending even with the place and the day at hand: the body comes in over it */
  const mounted = useDeferredValue(true, false);
  const today = at?.today ?? stickers.length > 0;
  const order = today ? STEPS : WITHOUT_STICKERS;
  const first = record.record.mood !== undefined ? "card" : today ? "today" : "mood";
  const step = at?.step ?? first;
  const failed = online && record.status === "error";
  // Wait for the day, and for photos only when the card will be drawn first (D40).
  const waiting =
    online && (!record.heard || pending || (step === "card" && photos.status === "pending"));
  useLayoutEffect(
    () =>
      history.subscribe(({ location }) => {
        const asked = closing.current;
        if (asked !== undefined) {
          const here = screenIndex(location);
          if (here !== asked.from) asked.moved = true;
          if (asked.refused) {
            asked.refused = false;
            if (here > asked.to) history.go(asked.to - here);
          }
        }
        if (location.pathname === pathname) setAt(keptAt(location.state));
      }),
    [history, pathname],
  );
  if (!ready && mounted && !waiting && !failed && at !== undefined) setReady(true);
  /* a visit that has no place in the history yet is given its entries as soon as the day is read */
  useLayoutEffect(() => {
    if (ready || waiting || failed || history.location.pathname !== pathname) return;
    if (keptAt(history.location.state) === undefined) openAt(history, order, first, date);
  }, [ready, waiting, failed, history, pathname, order, first, date]);

  const index = order.indexOf(step);
  /* nothing more is asked of the history while a close is on its way */
  const active = (): boolean =>
    at !== undefined &&
    closing.current?.moved !== false &&
    history.location.pathname === pathname &&
    keptAt(history.location.state)?.step === at.step;
  return {
    ready: ready && at !== undefined,
    failed,
    reload: record.refetch,
    step,
    position: { of: index + 1, total: order.length },
    stickers,
    fresh: at?.fresh === true,
    next: () => {
      const after = order[index + 1];
      if (after !== undefined && active())
        keepAt(history, history.location.href, { step: after, today, fresh: after === "card" });
    },
    go: (to) => {
      const target = order.indexOf(to);
      if (target >= 0 && target < index && active()) history.go(target - index);
    },
    back: () => {
      if (index <= 0 || !active()) return false;
      history.back();
      return true;
    },
    close: () => {
      /* the history has left the look back already, or is about to: a second press takes no second way out */
      if (
        at !== undefined &&
        (closing.current?.moved === false || keptAt(history.location.state) === undefined)
      )
        return true;
      if (index < 0 || !active()) return false;
      closing.current?.letGo();
      const from = screenIndex(history.location);
      const asked: Closing = {
        from,
        to: from - (index + 1),
        moved: false,
        refused: false,
        /* the phone's back pressed with the close, or while the look back is still drawn after it, is the same way out: the
           two together go no further than one. The move past `to` is refused before the router reads it, so the screen
           before is never drawn */
        letGo: history.block({
          enableBeforeUnload: false,
          blockerFn: ({ nextLocation }) => {
            asked.refused = screenIndex(nextLocation) < asked.to;
            return asked.refused;
          },
        }),
      };
      closing.current = asked;
      history.go(-(index + 1));
      return true;
    },
  };
}
