import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { Fade, useReducedMotion } from "./motion/index.ts";

/**
 * The band over a list that answers a press on one of its rows (why it did not go, what went with it). Its room opens in
 * its place (`Fade fit`), and as the row may be far down the list the page then goes to the band, as far as it takes to
 * see it and no further (`nearest`: no move when it is seen; the scroller's `scroll-padding-top` keeps it from under the
 * app bar; at once with reduced motion). Only once the room is whole: measured while it opens the band is cut, and the
 * browser, which holds what is on the screen in its place as room opens above it, takes the band on under the bar. The
 * page does not move when the person has asked about another row meanwhile (`stayed`), and a screen they have left has no
 * band to go to.
 */
export function AnswerNotice({
  told,
  stayed,
  children,
}: {
  /** What there is to say: the page goes to the band each time this is another value; falsy: there is no band. */
  readonly told: object | boolean | undefined;
  readonly stayed: () => boolean;
  readonly children: ReactNode;
}) {
  const room = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const bring = useEffectEvent((element: HTMLElement): void => {
    if (stayed())
      element.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  });
  useEffect(() => {
    const slot = room.current;
    if (!told || slot === null) return undefined;
    /* it is told the size once as it starts, and then as the room grows */
    const watch = new ResizeObserver(() => {
      const element = band.current;
      if (element === null) return;
      // half a pixel: the heights are fractions
      if (slot.getBoundingClientRect().height < element.getBoundingClientRect().height - 0.5)
        return;
      watch.disconnect();
      bring(element);
    });
    watch.observe(slot);
    return () => watch.disconnect();
  }, [told]);
  return (
    /* the list's gap is inside the room that opens (`pb-4`), so nothing under it jumps at the first or the last frame */
    <div ref={room} className="-mb-4">
      <Fade face={Boolean(told) && "told"} fit>
        <div ref={band} className="pb-4">
          {children}
        </div>
      </Fade>
    </div>
  );
}
