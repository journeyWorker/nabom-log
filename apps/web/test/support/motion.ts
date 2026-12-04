/**
 * What the motion tests read in the page (`motion-browser`, `motion-pill-browser`): the places of what they follow at
 * each animation frame from the moment of a change, and where the tabs and their pill are.
 */

/** One frame: when (ms since the change), and a list of numbers the page reads. */
export interface Frame {
  readonly at: number;
  readonly v: ReadonlyArray<number>;
}

/**
 * Runs `change` in the page, then reads `read` (an expression that gives an array of numbers) at the moment of the
 * change (before any frame is drawn for it) and at each frame for `span` ms. `during` is an optional second change made
 * `after` ms into it.
 */
export const FOLLOW = (
  change: string,
  read: string,
  span = 500,
  during = "",
  after = 0,
): string => `(async () => {
  const read = () => (${read});
  const frames = [];
  const started = performance.now();
  ${change};
  // a press is drawn at the end of its event, in a microtask: the first reading is after it
  await Promise.resolve();
  await Promise.resolve();
  frames.push({ at: 0, v: read() });
  let again = ${during === "" ? "true" : "false"};
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      if (!again && at >= ${after}) { again = true; ${during}; }
      frames.push({ at, v: read() });
      if (at < ${span}) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  return frames;
})()`;

/** `a` is `b`, to `by` pixels. */
export const near = (a: number, b: number, by = 0.6): boolean => Math.abs(a - b) <= by;

/** The first frame from which the values stay at their last ones (to `by`). */
export const settledAt = (frames: ReadonlyArray<Frame>, index: number, by = 0.6): number => {
  const end = frames[frames.length - 1]?.v[index] ?? 0;
  let last = 0;
  for (const frame of frames) if (!near(frame.v[index] ?? 0, end, by)) last = frame.at;
  return last;
};

/** Where a link of the tabs is, by its text. */
export const LINK = (name: string): string =>
  `[...document.querySelectorAll("nav a")].find((a) => a.textContent === "${name}")`;
/** The tabs' pill. */
export const MARK = `document.querySelector("nav [data-slot=glide-mark]")`;
