/**
 * The day tab's line of numbers in the app itself (`support/day-lab.ts`: the dev server with its mock account, a real
 * Chrome): a press on a plan's circle is a write of the person, and the number it changes rolls (D86).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

interface Frame {
  readonly at: number;
  readonly v: ReadonlyArray<number>;
}

const SUMMARY = `[...document.querySelectorAll("p")].find((p) => p.querySelector(".sr-only") !== null && /해냄/.test(p.textContent))`;
const SENTENCE = `${SUMMARY}.querySelector(".sr-only").textContent`;
/** The first open plan's circle of the band. */
const OPEN_CIRCLE = `[...document.querySelectorAll("[data-slot=band-rows] button[data-slot=pressable]")].find((b) => /, 안 ?함$/.test(b.getAttribute("aria-label")))`;
/** The done number's cell: how many numbers it holds, the translate of the newest and its opacity; the line's, the weather's and the date's places; and how many animations of a number have started. */
const READ = `(() => {
  const cell = ${SUMMARY}.querySelectorAll("[data-slot=roll]")[1];
  const kids = [...cell.children];
  const last = cell.querySelector("[data-slot=roll-now]");
  const box = (selector) => document.querySelector(selector).getBoundingClientRect();
  return [kids.length, new DOMMatrixReadOnly(getComputedStyle(last).transform).m42, Number(getComputedStyle(last).opacity), ${SUMMARY}.getBoundingClientRect().height, box("[data-slot=weather]").top, [...document.querySelectorAll("h2")].find((h) => /요일/.test(h.textContent)).getBoundingClientRect().top, window.__rollsStarted ?? 0];
})()`;

const FOLLOW = (change: string): string => `(async () => {
  const frames = [];
  const started = performance.now();
  /* an animation of a number is counted once it has started (its \`ready\`): a main thread four times slower can let a
     whole roll go by between two frames, so the frames alone cannot say when it began */
  window.__rollsStarted = 0;
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const made = animate.apply(this, args);
    if (this.closest?.("[data-slot=roll]") != null) made.ready.then(() => { window.__rollsStarted += 1; }, () => {});
    return made;
  };
  ${change};
  await Promise.resolve();
  frames.push({ at: 0, v: ${READ} });
  /* a second at least, and 300ms from the frame the roll is seen to have started at: a slow runner can start it late in
     that second. One that never starts is given five */
  let rolled;
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      const v = ${READ};
      frames.push({ at, v });
      if (rolled === undefined && v[6] > 0) rolled = at;
      const until = rolled === undefined ? 5000 : Math.max(1000, rolled + 300);
      if (at < until) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  Element.prototype.animate = animate;
  return frames;
})()`;

describe("app.motion.12: a press on a circle of the day tab rolls the number it changes", () => {
  test("app.motion.12: the done number comes up from below, rests by 250ms, goes back down when pressed again, and the date line holds", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open(412, 915);
    await tab.evaluate("document.querySelector('[data-slot=passed-line] button')?.click()");
    await tab.evaluate(
      "[...document.querySelectorAll('button')].find((each) => /^\\d+개 더$/.test(each.textContent.trim()))?.click()",
    );
    await untilTrue(tab, `${OPEN_CIRCLE} !== undefined`);
    // a main thread that is four times slower, which a loaded runner is: the roll is not the main thread's to finish
    await tab.throttleCpu(Number(process.env["MOTION_CPU"] ?? 4));
    const before = await tab.evaluate<string>(SENTENCE);
    const press = await tab.evaluate<ReadonlyArray<Frame>>(FOLLOW(`${OPEN_CIRCLE}.click()`));
    const after = await tab.evaluate<string>(SENTENCE);
    expect(after).not.toBe(before);
    // the write is shown, and the number rolls from there: one more than before, up from below
    const rolling = press.find((frame) => frame.v[0] === 2);
    expect(rolling, "the number rolled").toBeDefined();
    expect((rolling as Frame).v[1]).toBeGreaterThan(0);
    const end = press[press.length - 1] as Frame;
    expect(end.v[0]).toBe(1);
    expect(end.v[1]).toBeCloseTo(0, 2);
    // 250ms after the roll's own start (the write is shown when the device has kept it, and the first frame of a slow main thread comes late: the length is the roll's, not those): it is over
    const started = press.find((frame) => (frame.v[6] as number) > 0) as Frame;
    expect(started, "the roll's animation started").toBeDefined();
    const at250 = press.find((frame) => frame.at >= started.at + 250) as Frame;
    expect(at250.v[0]).toBe(1);
    // the line, the weather and the date do not move at any frame
    for (const frame of press)
      for (const index of [3, 4, 5])
        expect(frame.v[index]).toBeCloseTo((press[0] as Frame).v[index] as number, 2);
    // pressed again: the other way
    const back = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `[...document.querySelectorAll("[data-slot=band-rows] button[data-slot=pressable]")].find((b) => /, 함$/.test(b.getAttribute("aria-label"))).click()`,
      ),
    );
    expect(back.some((frame) => frame.v[0] === 2)).toBe(true);
  }, 120_000);
});

test.each([false, true])(
  "app.motion: tab navigation plays both fades (reduced: %s)",
  async (reduceMotion) => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open(390, 844);
    await tab.media({ reduceMotion });
    const fades = await tab.evaluate<{
      readonly entering: number;
      readonly leaving: number;
      readonly midway: boolean;
    }>(`(async () => {
    const deadline = performance.now() + 2500;
    const page = document.getElementById("root");
    const next = () => new Promise((done) => requestAnimationFrame(done));
    document.querySelector('nav a[href="/growth"]').click();
    while (performance.now() < deadline) {
      await next();
      const animations = document.getAnimations();
      const enter = animations.find((animation) => animation.animationName === "nabom-page-in" && animation.effect.target === page && !animation.effect.pseudoElement);
      const leave = animations.find((animation) => animation.animationName === "nabom-page-out" && animation.effect.pseudoElement === "::view-transition-old(root)");
      if (!enter || !leave) continue;
      const inProgress = enter.effect.getComputedTiming().progress;
      const outProgress = leave.effect.getComputedTiming().progress;
      const opacity = Number(getComputedStyle(page).opacity);
      if (opacity > 0 && opacity < 1 && inProgress > 0 && inProgress < 1 && outProgress > 0 && outProgress < 1) {
        return { entering: enter.effect.getTiming().duration, leaving: leave.effect.getTiming().duration, midway: true };
      }
    }
    return { entering: 0, leaving: 0, midway: false };
  })()`);
    expect(fades).toEqual({
      entering: reduceMotion ? 150 : 200,
      leaving: reduceMotion ? 100 : 150,
      midway: true,
    });
  },
  30_000,
);
