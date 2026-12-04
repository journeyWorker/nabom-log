/**
 * The tab bar's pill and the side navigation's (D86), at each frame in a real browser, as the app draws them on its own
 * style sheet (`support/appbar-lab.ts`, the screen `tabs`): it glides to the pressed tab, goes on from where it is when
 * another is pressed on its way, and stands where it is drawn. The glide is judged by its own clock (its CSS
 * transition), not the runner's: a loaded runner draws the first frame late and the glide with it.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, type AppBarLab } from "./support/appbar-lab.ts";
import {
  expectGlide,
  FOLLOW,
  LATE,
  LINK,
  MARK,
  near,
  PLAY,
  type Frame,
  type Played,
} from "./support/motion.ts";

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

describe("app.motion.01: the pill of the bar glides to the pressed tab in 200ms and nothing else moves", () => {
  test("app.motion.01: the pill's left goes from the day to the growth tab through the places between, and the names and the bar stay", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("tabs", 390);
      const glided = await tab.evaluate<Played>(
        PLAY(
          `${LINK("성장")}.click()`,
          `[${MARK}.getBoundingClientRect().left, ${LINK("하루")}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().width, document.querySelector("nav > div").getBoundingClientRect().top, document.querySelector("nav > div").getBoundingClientRect().height, ${LINK("성장")}.getBoundingClientRect().top, ${MARK}.getBoundingClientRect().width, ${MARK}.getBoundingClientRect().height]`,
          `${MARK}.getAnimations()`,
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
    const { start, growth, from, album, glided } = await tab.evaluate<{
      start: number;
      growth: number;
      from: number;
      album: number;
      glided: Played;
    }>(`(async () => {
      const pill = ${MARK};
      const growthTab = ${LINK("성장")};
      const albumTab = ${LINK("사진첩")};
      const left = (element) => element.getBoundingClientRect().left;
      const start = left(pill);
      growthTab.click();
      await Promise.resolve();
      await Promise.resolve();
      const first = pill.getAnimations().find((animation) => animation.transitionProperty === "transform");
      // Stop at a visible place during the first glide, even if the next frame itself is late.
      first.pause();
      first.currentTime = 80;
      const from = left(pill);
      const glided = await ${PLAY("albumTab.click()", `[left(pill), ${PILL_COUNT}]`, "pill.getAnimations()")};
      return { start, growth: left(growthTab), from, album: left(albumTab), glided };
    })()`);
    expect(from).toBeGreaterThan(start + 5);
    expect(from).toBeLessThan(growth - 5);
    expectGlide(glided, 0, from, album);
    let previous = from;
    for (const frame of glided.frames) {
      const [left, pills] = frame.v;
      expect(left as number).toBeGreaterThanOrEqual(previous - 0.01);
      expect(pills).toBe(1);
      previous = left as number;
    }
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
      const glided = await tab.evaluate<Played>(
        PLAY(
          `${LINK("성장")}.click()`,
          `[${MARK}.getBoundingClientRect().top, ${MARK}.getBoundingClientRect().left, ${LINK("하루")}.getBoundingClientRect().top, ${LINK("성장")}.getBoundingClientRect().top]`,
          `${MARK}.getAnimations()`,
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
