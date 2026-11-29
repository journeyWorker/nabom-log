/** A finger this near the top or the bottom of the scroller (px) scrolls it. */
const EDGE = 56;
/** How fast it scrolls at the very edge (px a second): the day is 1,344px long, so a carried row is never swept past the hour it was aimed at. */
const MAX_SPEED = 240;
/** The finger waits this long (ms) in the zone before the scroll begins: a row passing the edge on its way elsewhere moves nothing. */
const DWELL_MS = 300;

/**
 * The scroll under a finger that carries something over a scroller (a block, a row of the list): it begins after the finger
 * has stayed in the zone at the top or the bottom for a moment, and goes faster the nearer the edge the finger is, never
 * faster than `MAX_SPEED`. Call the function it returns at every frame with the finger's `y`; it scrolls as much as
 * the time since the last call allows, and says whether it scrolled.
 */
export const edgeScroll = (): ((scroller: HTMLElement, y: number) => boolean) => {
  let since: number | undefined;
  let last = performance.now();
  return (scroller, y) => {
    const now = performance.now();
    const dt = Math.min(now - last, 50);
    last = now;
    const box = scroller.getBoundingClientRect();
    const up = Math.min(Math.max((box.top + EDGE - y) / EDGE, 0), 1);
    const down = Math.min(Math.max((y - (box.bottom - EDGE)) / EDGE, 0), 1);
    if (up === 0 && down === 0) {
      since = undefined;
      return false;
    }
    since ??= now;
    if (now - since < DWELL_MS) return false;
    const before = scroller.scrollTop;
    scroller.scrollTop += ((down - up) * MAX_SPEED * dt) / 1000;
    return scroller.scrollTop !== before;
  };
};
