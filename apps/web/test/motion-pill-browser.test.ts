/**
 * The tab bar's pill and the side navigation's (D86), at each frame in a real browser, as the app draws them on its own
 * style sheet (`support/appbar-lab.ts`, the screen `tabs`): it glides to the pressed tab, goes on from where it is when
 * another is pressed on its way, and stands where it is drawn. The glide is judged by its own clock (its CSS
 * transition), not the runner's: a loaded runner draws the first frame late and the glide with it.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, type AppBarLab } from "./support/appbar-lab.ts";
import { FOLLOW, LINK, MARK, near, type Frame } from "./support/motion.ts";

let lab: AppBarLab | undefined;
beforeAll(async () => {
  lab = await openAppBarLab();
}, 60_000);
afterAll(async () => {
  await lab?.quit();
});

const needLab = (): AppBarLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

const PILL_COUNT = `document.querySelectorAll("nav [data-slot=glide-mark]:not([hidden])").length`;

/** A frame of the pill's glide: `own` is the glide's own time at that frame (0 before it is drawn, -1 once it has run out). */
interface GlideFrame extends Frame {
  readonly own: number;
}

/** What the pill's glide is (each transition on the pill right after the change), and its frames. */
interface Glided {
  readonly runs: ReadonlyArray<{
    readonly property: string;
    readonly duration: number;
    readonly easing: string;
  }>;
  readonly frames: ReadonlyArray<GlideFrame>;
}

/**
 * `FOLLOW` for the tabs' pill: runs `change`, then reads `read` at the moment of the change and at each frame until the
 * pill's glide (its CSS transition) has run out, a frame after it (5s at most). `late`: the page's main thread is held
 * that long before its first frame, as on a loaded runner whose frames come late (a transition starts at the first
 * frame the browser draws it in, so its 200ms start late too).
 */
const GLIDE = (change: string, read: string, late: number): string => `(async () => {
  const read = () => (${read});
  const own = () => ${MARK}.getAnimations()[0]?.currentTime ?? -1;
  const started = performance.now();
  ${change};
  await Promise.resolve();
  await Promise.resolve();
  const runs = ${MARK}.getAnimations().map((a) => ({ property: a.transitionProperty, duration: a.effect.getTiming().duration, easing: a.effect.getTiming().easing }));
  const frames = [{ at: 0, v: read(), own: own() }];
  const held = performance.now() + ${late};
  while (performance.now() < held);
  let ran = false;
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
const LATE = [0, 300] as const;

/**
 * The pill's glide by its own clock, not the runner's (D86): one transition of its transform, 200ms (`duration-base`)
 * easing in (`ease-enter`); the place read at `index` stays at `from` until the glide is drawn, is still well short of
 * `to` in the first half of it (a glide, not a jump), and is `to` once it has run out.
 */
const expectGlide = ({ runs, frames }: Glided, index: number, from: number, to: number): void => {
  expect(runs).toEqual([
    { property: "transform", duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  ]);
  const drawn = frames.findIndex((frame) => frame.own > 0);
  expect(drawn).toBeGreaterThan(0);
  for (const [i, frame] of frames.entries()) {
    const place = frame.v[index] as number;
    if (i < drawn) expect(near(place, from)).toBe(true);
    else if (frame.own === -1) expect(near(place, to)).toBe(true);
    else if (frame.own < 100) expect(place).toBeLessThan(to - 5);
  }
};

describe("app.motion.01: the pill of the bar glides to the pressed tab in 200ms and nothing else moves", () => {
  test("app.motion.01: the pill's left goes from the day to the growth tab through the places between, and the names and the bar stay", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("tabs", 390);
      const glided = await tab.evaluate<Glided>(
        GLIDE(
          `${LINK("성장")}.click()`,
          `[${MARK}.getBoundingClientRect().left, ${LINK("하루")}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().width, document.querySelector("nav > div").getBoundingClientRect().top, document.querySelector("nav > div").getBoundingClientRect().height, ${LINK("성장")}.getBoundingClientRect().top, ${MARK}.getBoundingClientRect().width, ${MARK}.getBoundingClientRect().height]`,
          late,
        ),
      );
      const { frames } = glided;
      const first = frames[0] as Frame;
      const last = frames[frames.length - 1] as Frame;
      const from = first.v[1] as number;
      const to = last.v[2] as number;
      // the first frame still shows it at the tab it left, and it ends at the tab pressed
      expect(near(first.v[0] as number, from)).toBe(true);
      expect(near(last.v[0] as number, to)).toBe(true);
      // it passes the places between, once, in one direction
      const lefts = frames.map((frame) => frame.v[0] as number);
      expect(lefts.some((left) => left > from + 5 && left < to - 5)).toBe(true);
      for (let i = 1; i < lefts.length; i += 1)
        expect(lefts[i] as number).toBeGreaterThanOrEqual((lefts[i - 1] as number) - 0.01);
      // 200ms of its own from the first frame it is drawn in, however late the runner draws that frame
      expectGlide(glided, 0, from, to);
      // the tabs' places and size, the bar and the pill's own size do not change at any frame
      for (const frame of frames) {
        expect(near(frame.v[1] as number, first.v[1] as number, 0.01)).toBe(true);
        expect(near(frame.v[2] as number, first.v[2] as number, 0.01)).toBe(true);
        expect(near(frame.v[3] as number, first.v[3] as number, 0.01)).toBe(true);
        expect(near(frame.v[4] as number, first.v[4] as number, 0.01)).toBe(true);
        expect(near(frame.v[5] as number, first.v[5] as number, 0.01)).toBe(true);
        expect(near(frame.v[6] as number, first.v[6] as number, 0.01)).toBe(true);
        expect(near(frame.v[7] as number, first.v[7] as number, 0.5)).toBe(true);
        expect(near(frame.v[8] as number, first.v[8] as number, 0.5)).toBe(true);
      }
    }
  }, 60_000);
});

describe("app.motion.02: a tab pressed while the pill is on its way takes it on from where it is", () => {
  test("app.motion.02: the pill does not go back to where it began, and there is one", async () => {
    const tab = await needLab().open("tabs", 390);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${LINK("성장")}.click()`,
        `[${MARK}.getBoundingClientRect().left, ${PILL_COUNT}, ${LINK("사진첩")}.getBoundingClientRect().left]`,
        500,
        `${LINK("사진첩")}.click()`,
        80,
      ),
    );
    const lefts = frames.map((frame) => frame.v[0] as number);
    const album = (frames[0] as Frame).v[2] as number;
    const start = lefts[0] as number;
    // no frame is a jump: the biggest step of one frame is far under the distance between two tabs
    let biggest = 0;
    for (let i = 1; i < lefts.length; i += 1)
      biggest = Math.max(biggest, Math.abs((lefts[i] as number) - (lefts[i - 1] as number)));
    expect(biggest).toBeLessThan(45);
    // it never goes back toward where it started, and it ends at the tab pressed last
    for (let i = 1; i < lefts.length; i += 1)
      expect(lefts[i] as number).toBeGreaterThanOrEqual((lefts[i - 1] as number) - 0.01);
    expect(lefts.every((left) => left >= start - 0.01)).toBe(true);
    expect(near(lefts[lefts.length - 1] as number, album)).toBe(true);
    for (const frame of frames) expect(frame.v[1]).toBe(1);
  }, 60_000);
});

describe("app.design.71: a tab pressed again on the pill's way leaves one pill, and with reduced motion the pill stands at once", () => {
  /** The pill's left, how many pills are drawn, and what must not move: the names of the tabs and the bar. */
  const READ = `[${MARK}.getBoundingClientRect().left, ${PILL_COUNT}, ${LINK("하루")}.getBoundingClientRect().left, ${LINK("사진첩")}.getBoundingClientRect().left, document.querySelector("nav > div").getBoundingClientRect().top]`;

  test("app.design.71: 성장 then 사진첩 80ms later: one pill at every frame, it ends on 사진첩, and the names and the bar stay", async () => {
    const tab = await needLab().open("tabs", 412);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(`${LINK("성장")}.click()`, READ, 500, `${LINK("사진첩")}.click()`, 80),
    );
    const first = frames[0] as Frame;
    for (const frame of frames) {
      expect(frame.v[1]).toBe(1);
      expect(near(frame.v[2] as number, first.v[2] as number, 0.01)).toBe(true);
      expect(near(frame.v[3] as number, first.v[3] as number, 0.01)).toBe(true);
      expect(near(frame.v[4] as number, first.v[4] as number, 0.01)).toBe(true);
    }
    expect(near((frames[frames.length - 1] as Frame).v[0] as number, first.v[3] as number)).toBe(
      true,
    );
  }, 60_000);

  test("app.design.71: with reduced motion the pill is on 성장 at the first frame after the press, passing no place between", async () => {
    const tab = await needLab().open("tabs", 412, true);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${LINK("성장")}.click()`,
        `[${MARK}.getBoundingClientRect().left, ${PILL_COUNT}, ${LINK("성장")}.getBoundingClientRect().left]`,
        300,
      ),
    );
    const to = (frames[0] as Frame).v[2] as number;
    // every frame drawn after the press has the pill on the new tab: there is no frame of it on its way
    for (const frame of frames.slice(1)) {
      expect(near(frame.v[0] as number, to)).toBe(true);
      expect(frame.v[1]).toBe(1);
    }
  }, 60_000);
});

describe("app.motion.03: the pill of the side navigation glides down and up the same way", () => {
  test("app.motion.03: the pill's top goes from the day to the growth tab through the places between, and its left stays", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("tabs", 1280);
      await tab.evaluate("window.setWide(true)");
      await tab.evaluate(
        `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`,
      );
      const glided = await tab.evaluate<Glided>(
        GLIDE(
          `${LINK("성장")}.click()`,
          `[${MARK}.getBoundingClientRect().top, ${MARK}.getBoundingClientRect().left, ${LINK("하루")}.getBoundingClientRect().top, ${LINK("성장")}.getBoundingClientRect().top]`,
          late,
        ),
      );
      const { frames } = glided;
      const first = frames[0] as Frame;
      const last = frames[frames.length - 1] as Frame;
      const from = first.v[2] as number;
      const to = first.v[3] as number;
      expect(near(first.v[0] as number, from)).toBe(true);
      expect(near(last.v[0] as number, to)).toBe(true);
      expect(
        frames.some(
          (frame) => (frame.v[0] as number) > from + 5 && (frame.v[0] as number) < to - 5,
        ),
      ).toBe(true);
      expectGlide(glided, 0, from, to);
      for (const frame of frames)
        expect(near(frame.v[1] as number, first.v[1] as number, 0.01)).toBe(true);
    }
  }, 60_000);
});

describe("app.motion.04: the pill does not glide when it is drawn, when the navigation changes form or when the gear comes and goes", () => {
  test("app.motion.04: it stands at the lit tab from the first frame, and at the form that replaces the other", async () => {
    const tab = await needLab().open("tabs", 1280);
    // drawn: it is at the lit tab in the first frame, and does not move
    const drawn = await tab.evaluate<ReadonlyArray<Frame>>(
      `(async () => { const out = []; const started = performance.now(); await new Promise((done) => { const frame = () => { const mark = ${MARK}; const link = ${LINK("하루")}; out.push({ at: performance.now() - started, v: [mark === null || mark.hidden ? -1 : mark.getBoundingClientRect().left, link.getBoundingClientRect().left] }); if (performance.now() - started < 300) requestAnimationFrame(frame); else done(); }; frame(); }); return out; })()`,
    );
    for (const frame of drawn)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
    // the bar is replaced by the side navigation: the new pill is at its tab at the first frame and stays
    const swapped = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setWide(true)",
        `[${MARK}.hidden ? -1 : ${MARK}.getBoundingClientRect().top, ${LINK("하루")}.getBoundingClientRect().top]`,
        400,
      ),
    );
    for (const frame of swapped)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
  }, 60_000);

  test("app.motion.04: the gear takes the pill away without a move, and gives it back at the lit tab", async () => {
    const tab = await needLab().open("tabs", 1280);
    await tab.evaluate("window.setWide(true)");
    await tab.evaluate(
      `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`,
    );
    const away = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW("window.setGear(true)", `[${MARK}.hidden ? 1 : 0]`, 300),
    );
    for (const frame of away) expect(frame.v[0]).toBe(1);
    const back = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setGear(false)",
        `[${MARK}.hidden ? -1 : ${MARK}.getBoundingClientRect().top, ${LINK("하루")}.getBoundingClientRect().top]`,
        300,
      ),
    );
    for (const frame of back)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
  }, 60_000);
});
