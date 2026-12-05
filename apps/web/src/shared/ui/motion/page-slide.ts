import { animate, useMotionValue } from "motion/react";
import { useEffect, useEffectEvent } from "react";
import { DURATIONS, EASES } from "./tokens.ts";

/** The body and footer share one movement. Seed its first frame independently of the parent's entrance. */
export function usePageSlide(
  inline: boolean,
  reduce: boolean,
  leaving: boolean,
  onLeft: () => void,
) {
  const end = inline ? "100%" : "100vw";
  const rest = inline ? "0%" : "0vw";
  const x = useMotionValue(reduce ? rest : end);
  const opacity = useMotionValue(reduce ? 0 : 1);
  const leave = useEffectEvent(onLeft);
  useEffect(() => {
    if (reduce) x.jump(rest);
    else opacity.jump(1);
    const timing = {
      duration: leaving
        ? reduce
          ? DURATIONS.instant
          : DURATIONS.fast
        : reduce
          ? DURATIONS.fast
          : DURATIONS.base,
      ease: leaving ? EASES.exit : EASES.enter,
      onComplete: () => {
        if (leaving) leave();
      },
    };
    const movement = reduce
      ? animate(opacity, leaving ? 0 : 1, timing)
      : animate(x, leaving ? end : rest, timing);
    return () => movement.stop();
  }, [end, leaving, opacity, reduce, rest, x]);
  return { x, opacity };
}
