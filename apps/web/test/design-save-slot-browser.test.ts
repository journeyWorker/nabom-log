/**
 * The room of a form's `저장` in a real browser (`support/appbar-lab.ts`, the screens `form` and `form5`: the app's own
 * `SaveSlot` in a flex column with a gap, a line under it): the line under the slot is asked for its place at each
 * frame while the room opens and while it closes. D40 says what is under the button is pushed on in 200ms, with no jump:
 * the gap of the form before the button must open with the button, not at the first frame (a slot of height 0 is a
 * child, and the form puts its gap before every child) and not close at the last.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, type AppBarLab } from "./support/appbar-lab.ts";

let lab: AppBarLab | undefined;
beforeAll(async () => {
  lab = await openAppBarLab();
}, 60_000);
afterAll(async () => {
  await lab?.quit();
});

/** What the page saw of the line under the slot. */
interface Frames {
  /** Where the line was before the change. */
  readonly base: number;
  /** Where it was at the moment the slot's node came into the page or left it: before a frame was drawn after it. */
  readonly atChange: number;
  /** Where it was at the last frame before that moment (the `base` when no frame was drawn yet). */
  readonly beforeChange: number;
  /** The place at each frame, from the change until the room has come to rest. */
  readonly ys: ReadonlyArray<number>;
  /** The room's own height and the button's, when it is open. */
  readonly room: number;
  readonly button: number;
}

/**
 * Changes the form (`window.setChanged`) and follows the line under the slot: its place at the moment the slot's node
 * comes into the page or leaves it (a mutation record: before any frame is drawn for it), and at every frame for 500ms.
 */
const FOLLOW = (open: boolean): string => `(async () => {
  const below = document.querySelector("[data-below]");
  const form = document.querySelector("[data-form]");
  const top = () => below.getBoundingClientRect().top;
  const base = top();
  const ys = [];
  let atChange = NaN;
  let beforeChange = base;
  let there = document.querySelector("[data-slot=save-slot]") !== null;
  let room = 0;
  let button = 0;
  const seen = new MutationObserver(() => {
    const now = document.querySelector("[data-slot=save-slot]") !== null;
    if (now === there || !Number.isNaN(atChange)) return;
    there = now;
    atChange = top();
    beforeChange = ys.length === 0 ? base : ys[ys.length - 1];
  });
  seen.observe(form, { childList: true });
  const started = performance.now();
  setChanged(${open});
  await new Promise((done) => {
    const frame = () => {
      ys.push(top());
      const slot = document.querySelector("[data-slot=save-slot]");
      if (slot !== null) {
        room = slot.getBoundingClientRect().height;
        button = slot.querySelector("button").getBoundingClientRect().height;
      }
      if (performance.now() - started < 500) requestAnimationFrame(frame);
      else done();
    };
    frame();
  });
  seen.disconnect();
  return { base, atChange, beforeChange, ys, room, button };
})()`;

for (const [screen, gap] of [
  ["form", 16],
  ["form5", 20],
] as const) {
  describe(`app.design.41: the room of 저장 in a form with a gap of ${gap}px opens and closes as one length`, () => {
    test(`app.design.41: gap ${gap}px: opening, the line under it does not jump at the first frame, only moves down, and rests the gap and the button below where it was`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.open(screen);
      const frames = await tab.evaluate<Frames>(FOLLOW(true));
      const where = JSON.stringify(frames);
      // the slot is in the page and has taken nothing yet: the gap is not paid before the button is there
      expect(Math.abs(frames.atChange - frames.base), where).toBeLessThan(0.5);
      for (let i = 1; i < frames.ys.length; i += 1)
        expect(frames.ys[i] ?? 0, where).toBeGreaterThanOrEqual((frames.ys[i - 1] ?? 0) - 0.01);
      const end = frames.ys.at(-1) ?? 0;
      expect(end - frames.base, where).toBeCloseTo(gap + frames.button, 0);
      expect(frames.room, where).toBeCloseTo(gap + frames.button, 0);
    }, 30_000);

    test(`app.design.41: gap ${gap}px: closing, the line under it only moves up, and the slot leaves where the line already is`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.open(screen);
      const opened = await tab.evaluate<Frames>(FOLLOW(true));
      const frames = await tab.evaluate<Frames>(FOLLOW(false));
      const where = JSON.stringify(frames);
      expect(frames.base, where).toBeCloseTo(opened.ys.at(-1) ?? 0, 0);
      for (let i = 1; i < frames.ys.length; i += 1)
        expect(frames.ys[i] ?? 0, where).toBeLessThanOrEqual((frames.ys[i - 1] ?? 0) + 0.01);
      // no gap is left to close at the last frame: the line was where it ends up, give or take the last frame's step
      expect(Math.abs(frames.beforeChange - frames.atChange), where).toBeLessThan(6);
      expect(Math.abs((frames.ys.at(-1) ?? 0) - opened.base), where).toBeLessThan(0.5);
    }, 30_000);
  });
}
