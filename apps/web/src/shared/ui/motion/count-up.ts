import { useEffect, useState } from "react";
import { monotonicMillis } from "../../runtime/index.ts";
import { DURATIONS } from "./tokens.ts";
import { useReducedMotion } from "./reduced-motion.ts";

/** Avara's curve for the fill and the number together (power3 out), so the two never drift apart. */
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/**
 * Avara's `useCountUp` (`progress-hooks`), held to what the person did: a number drawn with a `from` (the value it had
 * before the person stepped to another month) goes from there to `target` in 200ms, once, when it is drawn; a number
 * drawn with none is simply `target`, and so is every later change (a value that comes late moves nothing, D40: Avara's
 * run from zero when it first appears is not taken). Reduced motion: always `target`. The fill and the number of a bar
 * read the same value, so they move as one.
 */
export function useCountUp(target: number, from: number | undefined): number {
  const reduce = useReducedMotion();
  const [run] = useState(() =>
    from === undefined || reduce || from === target ? undefined : { from, to: target },
  );
  const [now, setNow] = useState(run?.from);
  useEffect(() => {
    if (run === undefined) return;
    const start = monotonicMillis();
    const length = DURATIONS.base * 1000;
    let frame = 0;
    const tick = (at: number): void => {
      /* a frame can be told a time just before the step it follows */
      const t = Math.min(1, Math.max(0, (at - start) / length));
      setNow(t >= 1 ? undefined : run.from + (run.to - run.from) * easeOutCubic(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return now ?? target;
}
