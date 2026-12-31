import { Duration } from "effect";
import { useEffect, useState } from "react";
import type { Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { partsOf, type LocalDate } from "~/shared/lib/dates.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** What the squirrel says when the day's last plan is checked: the three of the same place by turns (by the day), and what was seen when some were postponed. */
export const doneSceneText = (
  summary: { readonly done: number; readonly postponed: number; readonly total: number },
  date: LocalDate,
): string => {
  if (summary.postponed > 0)
    return m.day_done_mixed({ done: summary.done + 1, postponed: summary.postponed });
  const say = [m.day_done_all_a, m.day_done_all_b, m.day_done_all_c][partsOf(date).day % 3];
  return (say ?? m.day_done_all_a)({ total: summary.total });
};

/** How long the sticker of the last check is seen to drop and burst on its row before the scene comes over it. */
const STICK = Duration.millis(300);

/** The days whose last plan was checked and the scene was drawn, while the app is open: the scene covers a day once. */
const scened = new Set<LocalDate>();

/**
 * The scene that covers the day when its last open plan is checked (`DoneScene`): `cover` is called with the press, and
 * the scene waits until the row is drawn done (the write is on the device and the row has its sticker), then for the
 * sticker to stick and burst (300ms), and only then comes, so the check is seen first. A check the device could not
 * keep never shows the row done, and no scene comes. Reduced motion has no drop to wait for. A day is covered once while
 * the app is open.
 */
export function useDoneScene(
  date: LocalDate,
  lines: ReadonlyArray<Entry>,
): {
  /** What the squirrel says over the day, while the scene is there. */
  readonly text: string | undefined;
  readonly cover: (key: string, text: string) => void;
  readonly close: () => void;
} {
  const reduce = useReducedMotion();
  const [waiting, setWaiting] = useState<{ key: string; text: string } | undefined>(undefined);
  const [text, setText] = useState<string | undefined>(undefined);
  const stuck =
    waiting !== undefined &&
    lines.some((entry) => entry.key === waiting.key && entry.state === "done");
  useEffect(() => {
    if (!stuck || waiting === undefined) return;
    return afterDelay(reduce ? Duration.zero : STICK, () => {
      setWaiting(undefined);
      setText(waiting.text);
    });
  }, [stuck, waiting, reduce]);
  return {
    text,
    cover: (key, said) => {
      if (scened.has(date)) return;
      scened.add(date);
      setWaiting({ key, text: said });
    },
    close: () => setText(undefined),
  };
}
