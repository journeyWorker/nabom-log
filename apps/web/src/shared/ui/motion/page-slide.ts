import { animate, useMotionValue } from "motion/react";
import { useEffect, useEffectEvent } from "react";
import { DURATIONS, EASES } from "./tokens.ts";

const HELD = "data-page-held";
/** How far a leaving body steps: a tenth of its own width, not of the window's (from 600px it is a dialog's). */
const ASIDE = "10%";

/**
 * Runs `start` with the fades of the page move that draws this page: now, or as the router lets go of them (`holdFades`
 * in `app/router.tsx`, the one that says how long) while they are held. It gives back how to call that off.
 */
const withPageFades = (start: () => void): (() => void) => {
  const root = document.documentElement;
  if (!root.hasAttribute(HELD)) {
    start();
    return () => {};
  }
  const watch = new MutationObserver(() => {
    if (root.hasAttribute(HELD)) return;
    watch.disconnect();
    start();
  });
  watch.observe(root, { attributeFilter: [HELD] });
  return () => watch.disconnect();
};

/**
 * The body and footer share one movement. Seed its first frame independently of the parent's entrance. Leaving, they
 * step a tenth of the way out and stay drawn: the way back is taken when the step ends (`onLeft`), and the fade of that
 * page move takes them out with the whole page. A body that left the window first stood as bare paper under the head
 * until the screen before was drawn.
 */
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
    if (reduce || leaving) {
      const movement = reduce ? animate(opacity, 1, timing) : animate(x, ASIDE, timing);
      return () => movement.stop();
    }
    // out of the window until then: gone by under the held fades, it would not be seen to come in
    let entrance: { readonly stop: () => void } | undefined;
    const callOff = withPageFades(() => {
      entrance = animate(x, rest, timing);
    });
    return () => {
      callOff();
      entrance?.stop();
    };
  }, [leaving, opacity, reduce, rest, x]);
  return { x, opacity };
}
