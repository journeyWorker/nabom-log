import { Duration } from "effect";
import { monotonicMillis } from "~/shared/runtime/index.ts";

/** A finger this near the top or the bottom of the scroller (px) is at its edge. */
const EDGE = 56;
/** How fast the scroller goes while the finger is at the edge (px a second): the same at every depth and at every moment, it never gathers speed. */
const SPEED = 240;
/** The finger waits this long (ms) at the edge before the scroller goes: a row passing the edge on its way elsewhere moves nothing. */
const DWELL = Duration.millis(300);
/** One stay at the edge moves the scroller this far (px), an hour of the day's axis: for the next hour the finger leaves the edge and comes back. */
const STEP = 56;

/**
 * The scroll under a finger that carries something over a scroller (a block, a row of the list). A stay at the edge,
 * after `DWELL`, moves the scroller one `STEP` at `SPEED` and then it stands still, however long the finger stays; a
 * finger that leaves the edge (or the scroller, or is lifted) stops it at once, and the next stay is a new one. So a
 * carried row goes down the day an hour at a time, never past the hour it was aimed at. Call the function it returns at
 * every frame with the finger's `y` (`undefined` when the finger is not over the scroller) and the scroller's box when it is known already (it does not move while a row is carried, so it is measured once); it says whether it scrolled.
 */
export const edgeScroll = (): ((
  scroller: HTMLElement,
  y: number | undefined,
  box?: { readonly top: number; readonly bottom: number },
) => boolean) => {
  let side = 0;
  let since = 0;
  let spent = 0;
  let last = monotonicMillis();
  return (scroller, y, known) => {
    const now = monotonicMillis();
    const dt = Math.min(now - last, 50);
    last = now;
    const box = known ?? scroller.getBoundingClientRect();
    const at = y === undefined ? 0 : y < box.top + EDGE ? -1 : y > box.bottom - EDGE ? 1 : 0;
    if (at !== side) {
      side = at;
      since = now;
      spent = 0;
    }
    if (side === 0 || now - since < Duration.toMillis(DWELL) || spent >= STEP) return false;
    const before = scroller.scrollTop;
    scroller.scrollTop += side * Math.min((SPEED * dt) / 1000, STEP - spent);
    const moved = Math.abs(scroller.scrollTop - before);
    spent += moved;
    return moved > 0;
  };
};
