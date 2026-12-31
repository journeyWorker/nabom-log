import { Duration } from "effect";
import { useEffect, useEffectEvent, useRef } from "react";
import { afterDelay } from "~/shared/runtime/index.ts";
import { DURATIONS, useReducedMotion } from "~/shared/ui/motion/index.ts";
import type { Entry } from "~/entities/plan-item/index.ts";

/**
 * A row let go on the day with no time (a row of 언젠가 carried beside the day) comes in at the end of the day's rows: once
 * it is drawn the day is scrolled to it, to the middle, clear of the toast that says it was put there, and its face is lit
 * and fades back (`data-arrived` while it does). The rows drawn when it was let go are the ones it is not.
 */
export function useFollowPlaced(
  /** A row was just let go on the day with no time. */
  follow: boolean,
  /** The day was scrolled to it. */
  followed: () => void,
  lines: ReadonlyArray<Entry>,
): void {
  const done = useEffectEvent(followed);
  const reduce = useReducedMotion();
  const before = useRef<ReadonlySet<string> | undefined>(undefined);
  useEffect(() => {
    if (!follow) {
      before.current = undefined;
      return;
    }
    before.current ??= new Set(lines.map((entry) => entry.key));
    const added = lines.find((entry) => !before.current?.has(entry.key));
    if (added === undefined) return;
    const row = document.querySelector<HTMLElement>(
      `[data-slot=day-scroll] [data-key="${CSS.escape(added.key)}"]`,
    );
    done();
    if (row === null) return;
    row.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    row.dataset["arrived"] = "";
    const length = DURATIONS.arrive * 1000;
    const unmark = (): void => {
      delete row.dataset["arrived"];
      row.style.removeProperty("background-color");
    };
    if (reduce) {
      /* a reduced motion fades nothing: the face is lit at once and let go at once when the time is out */
      row.style.backgroundColor = "var(--accent)";
      afterDelay(Duration.seconds(DURATIONS.arrive), unmark);
      return;
    }
    row
      .animate([{ backgroundColor: "var(--accent)" }, { backgroundColor: "transparent" }], {
        duration: length,
        easing: "ease-in",
      })
      .finished.then(unmark, unmark);
  }, [follow, lines, reduce]);
}
