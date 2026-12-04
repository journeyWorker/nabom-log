/**
 * What the motion tests read in the page (`motion-browser`, `motion-pill-browser`): the places of what they follow at
 * each animation frame from the moment of a change, and where the tabs and their pill are. A move is judged by the
 * animation that plays it (its CSS transition or Web Animation: what it moves, for how long, how, and where things are at
 * its own time), not by the runner's clock: a loaded runner draws the first frame late, and the animation with it.
 */
import { expect } from "vite-plus/test";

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

/** A frame read with the clock of what a change set off: `own` is how far it is by its own time (0 before it is first drawn, -1 once nothing of it runs). */
export interface PlayedFrame extends Frame {
  readonly own: number;
}

/** One animation a change set off: what it moves (a transition's property, or the properties of its keyframes), for how long and how. */
export interface Run {
  readonly moves: string;
  readonly duration: number;
  readonly easing: string;
}

/** What a change set off (read right after it) and the frames until it has run out. */
export interface Played {
  readonly runs: ReadonlyArray<Run>;
  readonly frames: ReadonlyArray<PlayedFrame>;
}

/**
 * `FOLLOW` by the animations' own clock: runs `change`, then reads `read` at the moment of the change and at each frame
 * until what it set off among `animations` (an expression that gives a list of `Animation`s) has run out, a frame after
 * it (5s at most). `late`: the page's main thread is held that long before its first frame, as on a loaded runner whose
 * frames come late (an animation starts at the first frame the browser draws it in, so its 200ms start late too).
 */
export const PLAY = (
  change: string,
  read: string,
  animations: string,
  late = 0,
): string => `(async () => {
  const read = () => (${read});
  const running = () => (${animations}).filter((a) => a.playState === "running");
  const own = () => { const first = running()[0]; return first === undefined ? -1 : (first.currentTime ?? 0); };
  const started = performance.now();
  ${change};
  await Promise.resolve();
  await Promise.resolve();
  const runs = running().map((a) => ({ moves: a.transitionProperty ?? Object.keys(a.effect.getKeyframes()[0] ?? {}).filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key)).join(" "), duration: a.effect.getTiming().duration, easing: a.effect.getTiming().easing }));
  const frames = [{ at: 0, v: read(), own: own() }];
  const held = performance.now() + ${late};
  while (performance.now() < held);
  let ran = runs.length === 0;
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      const now = own();
      frames.push({ at, v: read(), own: now });
      if (now > 0) ran = true;
      if ((ran && now === -1) || at > 5000) done(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  return { runs, frames };
})()`;

/** As the page draws it, and on a runner whose first frame comes 300ms late. */
export const LATE = [0, 300] as const;

/** `ease-enter` and `ease-exit` (tokens.css) as an animation reports them. */
export const ENTER = "cubic-bezier(0.2, 0, 0, 1)";
export const EXIT = "cubic-bezier(0.4, 0, 1, 1)";

/**
 * The way of the value read at `index` by the clock of what plays it (`duration` ms): it is `from` until it is drawn,
 * between `from` and `to` while it plays and still well short of `to` in its first 30% (a way, not a jump), and `to` once
 * it has run out. At least one frame is drawn on the way.
 */
export const expectWay = (
  frames: ReadonlyArray<PlayedFrame>,
  index: number,
  from: number,
  to: number,
  duration: number,
  by = 0.6,
): void => {
  const drawn = frames.findIndex((frame) => frame.own > 0);
  expect(drawn).toBeGreaterThan(0);
  expect(frames.some((frame) => frame.own > 0 && frame.own < duration)).toBe(true);
  const [low, high] = from < to ? [from - by, to + by] : [to - by, from + by];
  for (const [i, frame] of frames.entries()) {
    const place = frame.v[index] as number;
    if (i < drawn) expect(near(place, from, by)).toBe(true);
    else if (frame.own === -1) expect(near(place, to, by)).toBe(true);
    else {
      expect(place >= low && place <= high).toBe(true);
      if (frame.own < duration * 0.3)
        expect(Math.abs(to - place)).toBeGreaterThan(Math.abs(to - from) * 0.15);
    }
  }
};

/** A chosen mark's glide (the tabs' pill, a `Segmented`'s mark, D86): one transition of its transform, 200ms (`duration-base`) easing in, on its way from `from` to `to`. */
export const expectGlide = (
  { runs, frames }: Played,
  index: number,
  from: number,
  to: number,
): void => {
  expect(runs).toEqual([{ moves: "transform", duration: 200, easing: ENTER }]);
  expectWay(frames, index, from, to, 200);
};
